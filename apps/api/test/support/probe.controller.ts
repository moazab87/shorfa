import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { AppException } from '../../src/platform/errors/app.exception.js';
import { ErrorCode } from '../../src/platform/errors/error-codes.js';
import {
  type CursorPageQuery,
  cursorPageQuerySchema,
} from '../../src/platform/pagination/cursor-pagination.js';
import { RateLimit } from '../../src/platform/rate-limit/rate-limit.guard.js';

export const echoSchema = z.strictObject({
  name: z.string().min(2),
  amount: z.string().regex(/^\d+\.\d{2}$/),
});

/** Test-only routes that exercise the global HTTP pipeline (never registered in the app). */
@Controller('__test')
export class ProbeController {
  @Post('echo')
  echo(@Body({ schema: echoSchema }) body: z.infer<typeof echoSchema>) {
    return body;
  }

  @Get('list')
  list(@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery) {
    return query;
  }

  @Get('boom')
  boom(): never {
    throw new Error('connection to db failed: password=hunter2');
  }

  @Get('conflict')
  conflict(): never {
    throw new AppException(ErrorCode.CONFLICT, 409, [{ code: 'already_exists' }]);
  }

  @Get('limited')
  @RateLimit('test_probe', { limit: 2, windowSeconds: 60 })
  limited() {
    return { ok: true };
  }
}
