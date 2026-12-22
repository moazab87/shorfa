import { Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { type Request } from 'express';
import { Prisma, type User } from '../../generated/prisma/client.js';
import { AuditService } from '../../platform/audit/audit.service.js';
import { AppConfig } from '../../platform/config/app-config.js';
import { DatabaseService } from '../../platform/database/database.service.js';
import { AppException, type ErrorDetail } from '../../platform/errors/app.exception.js';
import { ErrorCode } from '../../platform/errors/error-codes.js';
import { type EmailJob, Mailer } from '../../platform/mail/mail.types.js';
import { resolvePolicy } from '../../platform/rate-limit/rate-limit.policy.js';
import { rateLimited, RateLimitService } from '../../platform/rate-limit/rate-limit.service.js';
import {
  type LoginInput,
  type Me,
  type RegisterInput,
  type UpdateProfileInput,
} from './identity.schemas.js';
import { PasswordHasher } from './password-hasher.js';
import { checkPassword } from './password-policy.js';
import { type Session, SessionStore } from './session.store.js';
import {
  EMAIL_VERIFICATION_TTL_MS,
  hashToken,
  newToken,
  normalizeEmail,
  PASSWORD_RESET_TTL_MS,
} from './tokens.js';

/** Architecture §12 defaults; each can be overridden with RATE_LIMIT_<NAME>=<limit>/<seconds>. */
export const POLICIES = {
  loginFailures: resolvePolicy('login_failures', { limit: 5, windowSeconds: 15 * 60 }),
  passwordReset: resolvePolicy('password_reset', { limit: 3, windowSeconds: 3600 }),
  verifyResend: resolvePolicy('verify_resend', { limit: 3, windowSeconds: 3600 }),
};

export function toMe(user: User): Me {
  return {
    id: user.id,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    fullName: user.fullName,
    phone: user.phone,
    locale: user.locale,
    intent: user.intent,
    marketingOptIn: user.marketingOptInAt !== null,
    createdAt: user.createdAt.toISOString(),
  };
}

const fieldError = (details: ErrorDetail[]) =>
  new AppException(ErrorCode.VALIDATION_FAILED, 400, details);

@Injectable()
export class IdentityService implements OnModuleInit {
  private readonly logger = new Logger('Identity');
  /** Verified against when the email is unknown, so both paths cost one argon2 (M01-F03.AC2). */
  private dummyHash = '';

  constructor(
    private readonly db: DatabaseService,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionStore,
    private readonly limiter: RateLimitService,
    private readonly mailer: Mailer,
    private readonly audit: AuditService,
    private readonly config: AppConfig,
  ) {}

  async onModuleInit(): Promise<void> {
    this.dummyHash = await this.hasher.hash('dummy password for timing equalization');
  }

  private link(locale: string, path: string, token: string): string {
    // The token travels in the fragment: browsers never send it to any server or proxy log.
    return `${this.config.get('WEB_BASE_URL')}/${locale}/${path}#token=${token}`;
  }

  private async send(job: EmailJob): Promise<void> {
    try {
      await this.mailer.send(job);
    } catch (err) {
      // The account change already happened; the user can request the email again.
      this.logger.error({ err, template: job.template }, 'Could not queue email');
    }
  }

  // ---- M01-F01 sign up ------------------------------------------------------------------

  /**
   * Same response whether or not the email exists (M01-F01.AC2, PRD-P26): no session is
   * created at sign-up; the user signs in afterwards with restricted access until verified.
   */
  async register(input: RegisterInput, req: Request): Promise<void> {
    const problems = checkPassword(input.password, 'password', [
      input.fullName,
      input.email.split('@')[0]!,
    ]);
    if (problems.length) throw fieldError(problems);

    // Hash first on both paths, so the response time does not reveal whether the email exists.
    const passwordHash = await this.hasher.hash(input.password);
    const existing = await this.db.client.user.findUnique({ where: { email: input.email } });
    if (existing) return this.registrationAttempt(existing);

    const now = new Date();
    const { token, hash } = newToken();
    let user: User;
    try {
      user = await this.db.client.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            email: input.email,
            passwordHash,
            fullName: input.fullName,
            phone: input.phone ?? null,
            locale: input.locale,
            intent: input.intent,
            termsAcceptedAt: now,
            marketingOptInAt: input.marketingOptIn ? now : null,
          },
        });
        await tx.emailVerificationToken.create({
          data: {
            userId: created.id,
            email: created.email,
            tokenHash: hash,
            expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_MS),
          },
        });
        await this.audit.record(
          {
            action: 'auth.signed_up',
            actorUserId: created.id,
            entityType: 'user',
            entityId: created.id,
            changes: {
              intent: input.intent,
              locale: input.locale,
              marketingOptIn: input.marketingOptIn,
            },
            req,
          },
          tx,
        );
        return created;
      });
    } catch (err) {
      // Lost a race with a concurrent sign-up for the same email: treat as existing.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const raced = await this.db.client.user.findUnique({ where: { email: input.email } });
        if (raced) return this.registrationAttempt(raced);
      }
      throw err;
    }
    await this.send({
      template: 'verify_email',
      to: user.email,
      locale: user.locale,
      params: { name: user.fullName, link: this.link(user.locale, 'verify-email', token) },
    });
  }

  private async registrationAttempt(user: User): Promise<void> {
    await this.send({
      template: 'registration_attempt',
      to: user.email,
      locale: user.locale,
      params: {
        name: user.fullName,
        resetLink: `${this.config.get('WEB_BASE_URL')}/${user.locale}/forgot-password`,
      },
    });
  }

  // ---- M01-F02 verify email -------------------------------------------------------------

  async verifyEmail(token: string, req: Request): Promise<void> {
    const now = new Date();
    const previous = await this.db.client.$transaction(async (tx) => {
      const record = await tx.emailVerificationToken.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: true },
      });
      if (!record || record.usedAt || record.expiresAt <= now || record.user.status !== 'ACTIVE') {
        throw new AppException(ErrorCode.TOKEN_INVALID, 400);
      }
      // Single use, also under concurrency: only one request can flip used_at.
      const claimed = await tx.emailVerificationToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new AppException(ErrorCode.TOKEN_INVALID, 400);

      const user = record.user;
      const changing = record.email !== user.email;
      if (changing) {
        const taken = await tx.user.findUnique({ where: { email: record.email } });
        if (taken) throw new AppException(ErrorCode.TOKEN_INVALID, 400);
      }
      await tx.user.update({
        where: { id: user.id },
        data: { email: record.email, emailVerifiedAt: now },
      });
      // Older links for the same address are now pointless; retire them.
      await tx.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      await this.audit.record(
        {
          action: 'auth.email_verified',
          actorUserId: user.id,
          entityType: 'user',
          entityId: user.id,
          changes: { emailChanged: changing },
          req,
        },
        tx,
      );
      return changing ? user : null;
    });
    // After commit: tell the old address that it no longer receives account email.
    if (previous) {
      await this.send({
        template: 'email_changed',
        to: previous.email,
        locale: previous.locale,
        params: { name: previous.fullName },
      });
    }
  }

  /** M01-F02.AC2: a new link for an unverified account. Identical response either way. */
  async resendVerification(email: string): Promise<void> {
    await this.limiter.consume(
      `verify_resend:email:${normalizeEmail(email)}`,
      POLICIES.verifyResend,
    );
    const user = await this.db.client.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt || user.status !== 'ACTIVE') return;
    await this.issueVerification(user, user.email);
  }

  private async issueVerification(user: User, email: string): Promise<void> {
    const { token, hash } = newToken();
    await this.db.client.emailVerificationToken.create({
      data: {
        userId: user.id,
        email,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + EMAIL_VERIFICATION_TTL_MS),
      },
    });
    await this.send({
      template: 'verify_email',
      to: email,
      locale: user.locale,
      params: { name: user.fullName, link: this.link(user.locale, 'verify-email', token) },
    });
  }

  // ---- M01-F03 sign in / out ------------------------------------------------------------

  async login(
    input: LoginInput,
    req: Request,
  ): Promise<{ user: User; sid: string; session: Session }> {
    const failureKey = `login_failures:${input.email}:${req.ip ?? 'unknown'}`;
    const { limit, windowSeconds } = POLICIES.loginFailures;
    const failures = await this.limiter.peek(failureKey, windowSeconds);
    if (failures.count >= limit) throw rateLimited(failures.retryAfterSeconds);

    const user = await this.db.client.user.findUnique({ where: { email: input.email } });
    const valid = await this.hasher.verify(input.password, user?.passwordHash ?? this.dummyHash);

    if (!user || !valid || user.status !== 'ACTIVE') {
      const result = await this.limiter.hit(failureKey, limit, windowSeconds);
      const locked = result.remaining === 0;
      await this.audit.recordSafely({
        action: locked ? 'auth.login_locked' : 'auth.login_failed',
        entityType: user ? 'user' : undefined,
        entityId: user?.id,
        req,
      });
      throw new AppException(ErrorCode.INVALID_CREDENTIALS, 401);
    }

    await this.limiter.reset(failureKey);
    const data: Prisma.UserUpdateInput = { lastLoginAt: new Date() };
    if (this.hasher.needsRehash(user.passwordHash))
      data.passwordHash = await this.hasher.hash(input.password);
    const updated = await this.db.client.user.update({ where: { id: user.id }, data });
    // A new session ID on every sign-in (no session fixation).
    const { sid, session } = await this.sessions.create(user.id);
    await this.audit.recordSafely({
      action: 'auth.login_succeeded',
      actorUserId: user.id,
      entityType: 'user',
      entityId: user.id,
      req,
    });
    return { user: updated, sid, session };
  }

  async logout(session: Session): Promise<void> {
    await this.sessions.revoke(session.id, session.userId);
  }

  async logoutAll(user: User, req: Request): Promise<void> {
    const count = await this.sessions.revokeAll(user.id);
    await this.audit.record({
      action: 'auth.sessions_revoked',
      actorUserId: user.id,
      entityType: 'user',
      entityId: user.id,
      changes: { sessions: count, reason: 'logout_all' },
      req,
    });
  }

  // ---- M01-F04 password reset -----------------------------------------------------------

  async forgotPassword(email: string, req: Request): Promise<void> {
    // Keyed by the address whether or not it exists, so the 429 reveals nothing either.
    await this.limiter.consume(`password_reset:email:${email}`, POLICIES.passwordReset);
    const user = await this.db.client.user.findUnique({ where: { email } });
    if (!user || user.status !== 'ACTIVE') return;
    const { token, hash } = newToken();
    await this.db.client.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
      },
    });
    await this.audit.record({
      action: 'auth.password_reset_requested',
      entityType: 'user',
      entityId: user.id,
      req,
    });
    await this.send({
      template: 'password_reset',
      to: user.email,
      locale: user.locale,
      params: { name: user.fullName, link: this.link(user.locale, 'reset-password', token) },
    });
  }

  async resetPassword(token: string, password: string, req: Request): Promise<void> {
    const now = new Date();
    const record = await this.db.client.passwordResetToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: true },
    });
    if (!record || record.usedAt || record.expiresAt <= now || record.user.status !== 'ACTIVE') {
      throw new AppException(ErrorCode.TOKEN_INVALID, 400);
    }
    const user = record.user;
    const problems = checkPassword(password, 'password', [
      user.fullName,
      user.email.split('@')[0]!,
    ]);
    if (problems.length) throw fieldError(problems);
    const passwordHash = await this.hasher.hash(password);

    await this.db.client.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) throw new AppException(ErrorCode.TOKEN_INVALID, 400);
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: now },
      });
      // The link reached this inbox, which proves the address too.
      await tx.user.update({
        where: { id: user.id },
        data: { passwordHash, emailVerifiedAt: user.emailVerifiedAt ?? now },
      });
      await this.audit.record(
        {
          action: 'auth.password_changed',
          actorUserId: user.id,
          entityType: 'user',
          entityId: user.id,
          changes: { via: 'reset' },
          req,
        },
        tx,
      );
    });
    await this.sessions.revokeAll(user.id);
    await this.send({
      template: 'password_changed',
      to: user.email,
      locale: user.locale,
      params: { name: user.fullName },
    });
  }

  // ---- M01-F07 profile --------------------------------------------------------------------

  async updateProfile(user: User, input: UpdateProfileInput, req: Request): Promise<User> {
    const data: Prisma.UserUpdateInput = {};
    if (input.fullName !== undefined) data.fullName = input.fullName;
    if (input.phone !== undefined) {
      data.phone = input.phone;
      if (input.phone !== user.phone) data.phoneVerifiedAt = null;
    }
    if (input.locale !== undefined) data.locale = input.locale;
    if (input.marketingOptIn !== undefined) {
      data.marketingOptInAt = input.marketingOptIn ? (user.marketingOptInAt ?? new Date()) : null;
    }
    return this.db.client.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id: user.id }, data });
      await this.audit.record(
        {
          action: 'user.profile_updated',
          actorUserId: user.id,
          entityType: 'user',
          entityId: user.id,
          // Field names plus non-contact values only (architecture §6.3).
          changes: {
            fields: Object.keys(input),
            ...(input.locale !== undefined && { locale: input.locale }),
            ...(input.marketingOptIn !== undefined && { marketingOptIn: input.marketingOptIn }),
          },
          req,
        },
        tx,
      );
      return updated;
    });
  }

  private async requirePassword(user: User, password: string): Promise<void> {
    if (!(await this.hasher.verify(password, user.passwordHash))) {
      throw fieldError([{ field: 'currentPassword', code: 'incorrect_password' }]);
    }
  }

  async changePassword(
    user: User,
    session: Session,
    current: string,
    next: string,
    req: Request,
  ): Promise<void> {
    await this.requirePassword(user, current);
    const problems = checkPassword(next, 'newPassword', [user.fullName, user.email.split('@')[0]!]);
    if (problems.length) throw fieldError(problems);
    const passwordHash = await this.hasher.hash(next);
    await this.db.client.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      await this.audit.record(
        {
          action: 'auth.password_changed',
          actorUserId: user.id,
          entityType: 'user',
          entityId: user.id,
          changes: { via: 'profile' },
          req,
        },
        tx,
      );
    });
    // Other devices are signed out; this one stays.
    await this.sessions.revokeAll(user.id, session.id);
    await this.send({
      template: 'password_changed',
      to: user.email,
      locale: user.locale,
      params: { name: user.fullName },
    });
  }

  /**
   * M01-F07: the new address gets a verification link; the current one stays active until then
   * and is told about the request. A taken address gets the same response and no link.
   */
  async requestEmailChange(
    user: User,
    newEmail: string,
    currentPassword: string,
    req: Request,
  ): Promise<void> {
    await this.requirePassword(user, currentPassword);
    if (newEmail === user.email) {
      throw fieldError([{ field: 'newEmail', code: 'same_as_current' }]);
    }
    await this.limiter.consume(`verify_resend:user:${user.id}`, POLICIES.verifyResend);
    await this.audit.record({
      action: 'user.email_change_requested',
      actorUserId: user.id,
      entityType: 'user',
      entityId: user.id,
      req,
    });
    await this.send({
      template: 'email_change_requested',
      to: user.email,
      locale: user.locale,
      params: { name: user.fullName, newEmail },
    });
    const taken = await this.db.client.user.findUnique({ where: { email: newEmail } });
    if (!taken) await this.issueVerification(user, newEmail);
  }
}
