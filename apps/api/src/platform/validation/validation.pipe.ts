import {
  StandardSchemaValidationPipe,
  type StandardSchemaValidationPipeOptions,
} from '@nestjs/common';
import { AppException, type ErrorDetail } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-codes.js';

type Issues = Parameters<NonNullable<StandardSchemaValidationPipeOptions['exceptionFactory']>>[0];

function pathToField(path: Issues[number]['path']): string | undefined {
  if (!path || path.length === 0) return undefined;
  return path
    .map((segment) => (typeof segment === 'object' ? segment.key : segment))
    .map(String)
    .join('.');
}

/** Maps Standard Schema issues to error-envelope details. */
export function issuesToDetails(issues: Issues): ErrorDetail[] {
  return issues.map((issue) => {
    const field = pathToField(issue.path);
    // Zod issues carry a `code`; other Standard Schema libraries may not.
    const code = (issue as { code?: unknown }).code;
    return {
      ...(field === undefined ? {} : { field }),
      code: typeof code === 'string' ? code : 'invalid',
      message: issue.message,
    };
  });
}

/**
 * Global validation (NestJS 12 Standard Schema pipe). Only parameters that declare a `schema`
 * are validated; DTO schemas use `z.strictObject` so unknown fields are rejected, not ignored.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new AppException(ErrorCode.VALIDATION_FAILED, 400, issuesToDetails(issues)),
  });
}
