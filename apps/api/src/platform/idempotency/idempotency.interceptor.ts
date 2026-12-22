import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  Logger,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request, type Response } from 'express';
import { catchError, from, mergeMap, type Observable, of } from 'rxjs';
import { AppException } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-codes.js';
import {
  getIdempotencyScope,
  IDEMPOTENT,
  type IdempotentOptions,
} from './idempotency.decorator.js';
import { IdempotencyStore } from './idempotency.store.js';
import { requestHash } from './request-hash.js';

export const IDEMPOTENCY_HEADER = 'idempotency-key';
/** 1–255 visible ASCII characters (a UUID is recommended to clients). */
const KEY_PATTERN = /^[\x21-\x7e]{1,255}$/;

/**
 * Replays the stored response for a repeated `Idempotency-Key` (same scope, same request).
 * A different request with the same key → 422; a concurrent duplicate → 409; a failed
 * request releases the key. Domain tables that must never duplicate (payments) also keep a
 * unique key column, because the record is completed after the handler's own transaction.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  private readonly logger = new Logger('Idempotency');

  constructor(
    private readonly reflector: Reflector,
    private readonly store: IdempotencyStore,
  ) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const options = this.reflector.getAllAndOverride<IdempotentOptions | undefined>(IDEMPOTENT, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!options || context.getType() !== 'http') return next.handle();

    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const idempotencyKey = req.header(IDEMPOTENCY_HEADER);

    if (idempotencyKey === undefined) {
      if (options.required) throw new AppException(ErrorCode.IDEMPOTENCY_KEY_REQUIRED, 400);
      return next.handle();
    }
    if (!KEY_PATTERN.test(idempotencyKey)) {
      throw new AppException(ErrorCode.VALIDATION_FAILED, 400, [
        {
          field: 'header.idempotency-key',
          code: 'invalid_format',
          message: 'Must be 1-255 visible ASCII characters',
        },
      ]);
    }
    const scopeKey = getIdempotencyScope(req);
    if (!scopeKey) throw new Error(`No idempotency scope resolved for ${req.method} ${req.path}`);

    const routePath = (req.route as { path?: string } | undefined)?.path ?? req.path;
    const claim = await this.store.claim({
      scopeKey,
      idempotencyKey,
      route: `${req.method} ${routePath}`.slice(0, 300),
      requestHash: requestHash(req.method, req.originalUrl, req.body),
    });

    switch (claim.kind) {
      case 'mismatch':
        throw new AppException(ErrorCode.IDEMPOTENCY_KEY_REUSED, 422);
      case 'in_progress':
        res.setHeader('Retry-After', '1');
        throw new AppException(ErrorCode.IDEMPOTENCY_REQUEST_IN_PROGRESS, 409);
      case 'replay':
        res.status(claim.status);
        res.setHeader('Idempotent-Replayed', 'true');
        return of(claim.body);
      case 'proceed':
        break;
    }

    return next.handle().pipe(
      mergeMap((body: unknown) =>
        from(this.store.complete(scopeKey, idempotencyKey, res.statusCode, body).then(() => body)),
      ),
      catchError((err: unknown) =>
        from(
          this.store
            .release(scopeKey, idempotencyKey)
            .catch((releaseErr: unknown) =>
              this.logger.error({ err: releaseErr }, 'Could not release idempotency key'),
            )
            .then(() => {
              throw err;
            }),
        ),
      ),
    );
  }
}
