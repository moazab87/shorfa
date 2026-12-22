import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import { type Request } from 'express';
import { type User } from '../../generated/prisma/client.js';
import { type Session } from './session.store.js';

export interface AuthContext {
  user: User;
  session: Session;
}

const contexts = new WeakMap<Request, AuthContext>();

export function setAuth(req: Request, auth: AuthContext): void {
  contexts.set(req, auth);
}

export function getAuth(req: Request): AuthContext | undefined {
  return contexts.get(req);
}

export const AUTH_REQUIREMENT = Symbol('AUTH_REQUIREMENT');
export type AuthRequirement = 'signed_in' | 'verified_email';

/** Route needs a signed-in user (`401` otherwise). */
export const SignedIn = () => SetMetadata(AUTH_REQUIREMENT, 'signed_in' satisfies AuthRequirement);

/** Restricted operation: signed in with a verified email (`403 EMAIL_NOT_VERIFIED`, M01-F02.AC3). */
export const VerifiedEmail = () =>
  SetMetadata(AUTH_REQUIREMENT, 'verified_email' satisfies AuthRequirement);

/** The resolved user and session; use only on routes marked `@SignedIn()` / `@VerifiedEmail()`. */
export const Auth = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthContext => {
  const auth = getAuth(ctx.switchToHttp().getRequest<Request>());
  if (!auth) throw new Error('@Auth() used on a route without @SignedIn() or @VerifiedEmail()');
  return auth;
});
