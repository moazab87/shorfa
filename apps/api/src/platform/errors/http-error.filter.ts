import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  Logger,
} from '@nestjs/common';
import { type Request, type Response } from 'express';
import { resolveLocale } from '../i18n/locale.js';
import { AppException, type ErrorDetail } from './app.exception.js';
import { codeForStatus, type ErrorCode } from './error-codes.js';
import { type ErrorEnvelope } from './error-envelope.js';
import { errorMessages } from './messages.js';

/** Errors thrown by Express middleware (e.g. body-parser) carry an HTTP status of their own. */
function middlewareStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const { status, statusCode, expose } = error as {
    status?: unknown;
    statusCode?: unknown;
    expose?: unknown;
  };
  const value = typeof status === 'number' ? status : statusCode;
  return typeof value === 'number' && value >= 400 && value < 500 && expose === true
    ? value
    : undefined;
}

/**
 * Turns every exception into the error envelope. Unexpected errors become `500 INTERNAL_ERROR`
 * with no internal detail in the response; the full error goes to the log with the request ID.
 */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request & { id?: unknown }>();
    const res = http.getResponse<Response>();

    let status: number;
    let code: ErrorCode;
    let details: ErrorDetail[] = [];

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      details = exception.details;
      for (const [name, value] of Object.entries(exception.headers)) res.setHeader(name, value);
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = codeForStatus(status);
    } else {
      status = middlewareStatus(exception) ?? 500;
      code = codeForStatus(status);
    }

    if (status >= 500) {
      this.logger.error({ err: exception, requestId: req.id }, 'Unhandled error');
    }

    const locale = resolveLocale(req.headers['accept-language']);
    const body: ErrorEnvelope = {
      error: {
        code,
        message: errorMessages[code][locale],
        details,
        requestId: typeof req.id === 'string' ? req.id : '',
      },
    };

    res.status(status).setHeader('Content-Language', locale).json(body);
  }
}
