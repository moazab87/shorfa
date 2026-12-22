import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { type Request } from 'express';
import { setIdempotencyScope } from '../../src/platform/idempotency/idempotency.decorator.js';

/** Test stand-in for the F4/F5 scope guard: the scope comes from `x-test-scope`. */
@Injectable()
export class TestScopeGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const scope = req.header('x-test-scope');
    if (scope) setIdempotencyScope(req, scope);
    return true;
  }
}
