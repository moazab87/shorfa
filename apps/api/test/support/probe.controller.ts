import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AppException } from '../../src/platform/errors/app.exception.js';
import { ErrorCode } from '../../src/platform/errors/error-codes.js';
import {
  type CursorPageQuery,
  cursorPageQuerySchema,
} from '../../src/platform/pagination/cursor-pagination.js';
import { VerifiedEmail } from '../../src/modules/identity/auth-context.js';
import { Idempotent } from '../../src/platform/idempotency/idempotency.decorator.js';
import { RateLimit } from '../../src/platform/rate-limit/rate-limit.guard.js';
import { TestScopeGuard } from './scope.guard.js';

export const echoSchema = z.strictObject({
  name: z.string().min(2),
  amount: z.string().regex(/^\d+\.\d{2}$/),
});

export const paySchema = z.strictObject({ amount: z.string(), fail: z.boolean().optional() });

/** Counts handler executions, so tests can prove a replay did not run the handler again. */
export const probeCounters = { pay: 0 };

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

  @Post('pay')
  @UseGuards(TestScopeGuard)
  @Idempotent({ required: true })
  async pay(@Body({ schema: paySchema }) body: z.infer<typeof paySchema>) {
    probeCounters.pay += 1;
    const n = probeCounters.pay;
    await new Promise((resolve) => setTimeout(resolve, 50));
    if (body.fail) throw new AppException(ErrorCode.CONFLICT, 409);
    return { n, amount: body.amount, at: new Date(0) };
  }

  @Post('note')
  @HttpCode(200)
  @UseGuards(TestScopeGuard)
  @Idempotent({ required: false })
  note() {
    probeCounters.pay += 1;
    return { n: probeCounters.pay };
  }

  /** A restricted operation (M01-F02.AC3): needs a verified email. */
  @Post('restricted')
  @HttpCode(200)
  @VerifiedEmail()
  restricted() {
    return { ok: true };
  }

  @Get('limited')
  @RateLimit('test_probe', { limit: 2, windowSeconds: 60 })
  limited() {
    return { ok: true };
  }
}
