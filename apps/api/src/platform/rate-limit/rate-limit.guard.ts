import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  Logger,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request, type Response } from 'express';
import { AppException } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-codes.js';
import { type RateLimitPolicy, resolvePolicy } from './rate-limit.policy.js';
import { RateLimitService } from './rate-limit.service.js';

interface RateLimitMetadata {
  name: string;
  policy: RateLimitPolicy;
}

const RATE_LIMIT_KEY = 'shorfa:rate-limit';

/**
 * Limits a route per client IP. `name` identifies the counter and the env override
 * (`RATE_LIMIT_<NAME>`); `defaults` apply when no override is set. Per-account limits
 * (e.g. per email on sign-in) call `RateLimitService` directly from the service (F4).
 */
export const RateLimit = (
  name: string,
  defaults: RateLimitPolicy,
): MethodDecorator & ClassDecorator =>
  SetMetadata(RATE_LIMIT_KEY, {
    name,
    policy: resolvePolicy(name, defaults),
  } satisfies RateLimitMetadata);

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly limiter: RateLimitService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<RateLimitMetadata | undefined>(RATE_LIMIT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!meta) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const client = req.ip ?? 'unknown';

    let result;
    try {
      result = await this.limiter.hit(
        `${meta.name}:ip:${client}`,
        meta.policy.limit,
        meta.policy.windowSeconds,
      );
    } catch (err) {
      // Fail closed: a limit that cannot be checked is not skipped (protects sign-in and OTP flows).
      this.logger.error({ err }, 'Rate limiter unavailable');
      throw new AppException(ErrorCode.SERVICE_UNAVAILABLE, 503);
    }

    res.setHeader('RateLimit-Limit', meta.policy.limit);
    res.setHeader('RateLimit-Remaining', result.remaining);
    if (!result.allowed) {
      res.setHeader('Retry-After', result.retryAfterSeconds);
      throw new AppException(ErrorCode.RATE_LIMITED, 429);
    }
    return true;
  }
}
