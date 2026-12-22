import { timingSafeEqual } from 'node:crypto';
import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Request, type Response } from 'express';
import { AppConfig } from '../../platform/config/app-config.js';
import { DatabaseService } from '../../platform/database/database.service.js';
import { AppException } from '../../platform/errors/app.exception.js';
import { ErrorCode } from '../../platform/errors/error-codes.js';
import { setIdempotencyScope } from '../../platform/idempotency/idempotency.decorator.js';
import { AUTH_REQUIREMENT, type AuthRequirement, getAuth, setAuth } from './auth-context.js';
import { clearSessionCookie, sessionCookieName } from './session-cookie.js';
import { SessionStore } from './session.store.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER = 'x-csrf-token';

function equalTokens(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Global guard (architecture §4.2, §12): resolves the session from the cookie, re-checks the
 * user on every request (a suspended user stops at the next request, M01-F05.AC2), enforces
 * CSRF on state-changing requests (Origin allow-list + synchronizer token for sessions), then
 * the route's requirement (`@SignedIn()` → 401, `@VerifiedEmail()` → 403 EMAIL_NOT_VERIFIED).
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly secure: boolean;
  private readonly cookieName: string;
  private readonly allowedOrigins: Set<string>;

  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionStore,
    private readonly db: DatabaseService,
    config: AppConfig,
  ) {
    this.secure = config.sessionCookieSecure;
    this.cookieName = sessionCookieName(this.secure);
    this.allowedOrigins = new Set(config.allowedOrigins);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const unsafe = !SAFE_METHODS.has(req.method);

    // Browsers send Origin on every cross-site and same-origin POST; a foreign one is refused
    // even without a session (login CSRF). Requests without Origin are not from a browser form.
    const origin = req.header('origin');
    if (unsafe && origin !== undefined && !this.allowedOrigins.has(origin)) {
      throw new AppException(ErrorCode.CSRF_FAILED, 403, [{ code: 'origin_not_allowed' }]);
    }

    const cookies = req.cookies as Record<string, string | undefined> | undefined;
    const sid = cookies?.[this.cookieName];
    if (sid) {
      const session = await this.sessions.resolve(sid);
      const user = session
        ? await this.db.client.user.findUnique({ where: { id: session.userId } })
        : null;
      if (session && user?.status === 'ACTIVE') {
        if (unsafe) {
          const token = req.header(CSRF_HEADER);
          if (!token || !equalTokens(token, session.csrfToken)) {
            throw new AppException(ErrorCode.CSRF_FAILED, 403, [{ code: 'csrf_token_mismatch' }]);
          }
        }
        setAuth(req, { user, session });
        setIdempotencyScope(req, `user:${user.id}`);
      } else {
        if (session) await this.sessions.revoke(session.id, session.userId);
        clearSessionCookie(res, this.secure);
      }
    }

    const requirement = this.reflector.getAllAndOverride<AuthRequirement | undefined>(
      AUTH_REQUIREMENT,
      [context.getHandler(), context.getClass()],
    );
    if (!requirement) return true;
    const auth = getAuth(req);
    if (!auth) throw new AppException(ErrorCode.UNAUTHENTICATED, 401);
    if (requirement === 'verified_email' && !auth.user.emailVerifiedAt) {
      throw new AppException(ErrorCode.EMAIL_NOT_VERIFIED, 403);
    }
    return true;
  }
}
