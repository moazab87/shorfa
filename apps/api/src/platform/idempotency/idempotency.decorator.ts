import { SetMetadata } from '@nestjs/common';
import { type Request } from 'express';

export const IDEMPOTENT = Symbol('IDEMPOTENT');

export interface IdempotentOptions {
  /** `true` on the routes listed in architecture §7 (money, leases); `false` = key optional. */
  required: boolean;
}

/** Marks a route as replay-safe with the `Idempotency-Key` header (architecture §6.2, §7). */
export const Idempotent = (options: IdempotentOptions): MethodDecorator & ClassDecorator =>
  SetMetadata(IDEMPOTENT, options);

const scopes = new WeakMap<Request, string>();

/**
 * Records whose keys a request's Idempotency-Key belongs to: the workspace for workspace
 * routes, the user otherwise. Set by the scope guard (slice F4/F5) before the interceptor runs.
 */
export function setIdempotencyScope(req: Request, scopeKey: string): void {
  scopes.set(req, scopeKey);
}

export function getIdempotencyScope(req: Request): string | undefined {
  return scopes.get(req);
}
