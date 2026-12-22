import { HttpException } from '@nestjs/common';
import { type ErrorCode } from './error-codes.js';

export interface ErrorDetail {
  /** Dotted path of the offending input, e.g. `body.startDate` or `query.limit`. */
  field?: string;
  /** Machine-readable reason, e.g. `invalid_type`, `too_small`, `unrecognized_keys`. */
  code: string;
  /** Developer-facing explanation (English); the user-facing text is the envelope `message`. */
  message?: string;
}

/**
 * The one exception type services throw for expected failures. The global filter turns it
 * into the error envelope with a translated message for `code`.
 */
export class AppException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: number,
    readonly details: ErrorDetail[] = [],
    /** Response headers to send with the error, e.g. `Retry-After`. */
    readonly headers: Record<string, string> = {},
  ) {
    super(code, status);
  }
}
