import { randomUUID } from 'node:crypto';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { errorEnvelopeSchema } from '../src/platform/errors/error-envelope.js';
import { CapturingMailer } from './support/capturing-mailer.js';
import { startPostgres, type TestDatabase } from './support/postgres-container.js';
import { startRedis } from './support/redis-container.js';
import { createTestApp } from './support/test-app.js';

let db: TestDatabase;
let redisContainer: StartedRedisContainer;
let redis: Redis;
let app: NestExpressApplication;
const mail = new CapturingMailer();
const PASSWORD = 'kettle-orbit-meadow-42';

const http = () => request(app.getHttpServer());
const errorOf = (res: request.Response) => errorEnvelopeSchema.parse(res.body).error;
const newEmail = () => `user-${randomUUID().slice(0, 8)}@example.test`;

async function sql<T extends pg.QueryResultRow>(text: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: db.systemUrl });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end();
  }
}

const registration = (email: string, extra: object = {}) => ({
  fullName: 'Mona Adel',
  email,
  password: PASSWORD,
  locale: 'en',
  intent: 'OWNER',
  acceptTerms: true,
  ...extra,
});

function sessionCookie(res: request.Response): string {
  const header = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = header?.find((c) => c.startsWith('sid='));
  if (!cookie) throw new Error('no session cookie set');
  return cookie.split(';')[0]!;
}

interface SignedIn {
  cookie: string;
  csrf: string;
}

async function login(email: string, password = PASSWORD): Promise<SignedIn> {
  const res = await http().post('/api/v1/auth/login').send({ email, password }).expect(200);
  return { cookie: sessionCookie(res), csrf: (res.body as { csrfToken: string }).csrfToken };
}

async function signUp(email = newEmail(), verify = true): Promise<string> {
  await http().post('/api/v1/auth/register').send(registration(email)).expect(202);
  if (verify) {
    await http()
      .post('/api/v1/auth/verify-email')
      .send({ token: mail.token('verify_email', email) })
      .expect(200);
  }
  return email;
}

const as = (s: SignedIn) => ({ Cookie: s.cookie, 'X-CSRF-Token': s.csrf });

beforeAll(async () => {
  [db, redisContainer] = await Promise.all([startPostgres(), startRedis()]);
  redis = new Redis(redisContainer.getConnectionUrl());
  app = await createTestApp({
    redisUrl: redisContainer.getConnectionUrl(),
    databaseUrl: db.appUrl,
    mailer: mail,
  });
});

afterAll(async () => {
  await app?.close();
  redis?.disconnect();
  await Promise.all([redisContainer?.stop(), db?.stop()]);
});

beforeEach(async () => {
  await redis.flushall(); // rate-limit windows are per IP and every test shares 127.0.0.1
  mail.clear();
});

describe('M01-F01 sign up', () => {
  it('AC1: creates an unverified user, sends verification in the chosen language, no session', async () => {
    const email = newEmail();
    const res = await http()
      .post('/api/v1/auth/register')
      .send(registration(email, { locale: 'ar', email: `  ${email.toUpperCase()} ` }))
      .expect(202);
    expect(res.body).toEqual({ status: 'accepted' });
    expect(res.headers['set-cookie']).toBeUndefined();
    const [user] = await sql<{ email: string; email_verified_at: Date | null; locale: string }>(
      'SELECT email, email_verified_at, locale FROM users WHERE email = $1',
      [email],
    );
    expect(user).toEqual({ email, email_verified_at: null, locale: 'ar' });
    const sent = mail.last('verify_email', email);
    expect(sent?.locale).toBe('ar');
    expect(mail.token('verify_email', email)).toMatch(/^[\w-]{43}$/);
  });

  it('AC2: an existing email gets the same response and the owner is told; no enumeration', async () => {
    const email = await signUp();
    mail.clear();
    const again = await http().post('/api/v1/auth/register').send(registration(email)).expect(202);
    expect(again.body).toEqual({ status: 'accepted' });
    expect(again.headers['set-cookie']).toBeUndefined();
    expect(mail.last('registration_attempt', email)).toBeDefined();
    expect(mail.last('verify_email', email)).toBeUndefined();
    expect(await sql('SELECT 1 FROM users WHERE email = $1', [email])).toHaveLength(1);
  });

  it('AC3: terms not accepted → field error', async () => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(registration(newEmail(), { acceptTerms: false }))
      .expect(400);
    expect(errorOf(res).details).toContainEqual(expect.objectContaining({ field: 'acceptTerms' }));
  });

  it('AC4: the 11th sign-up from one IP within the window gets 429', async () => {
    for (let i = 0; i < 10; i++) {
      await http().post('/api/v1/auth/register').send(registration(newEmail())).expect(202);
    }
    const res = await http()
      .post('/api/v1/auth/register')
      .set('Accept-Language', 'ar')
      .send(registration(newEmail()))
      .expect(429);
    expect(errorOf(res).message).toMatch(/محاولات/);
  });

  it.each([
    ['too short', 'short pw', 'too_short'],
    ['common', 'qwertyuiop', 'password_too_common'],
    ['contains the name', 'mona-adel-forever', 'password_contains_personal_info'],
  ])('rejects a %s password', async (_name, password, code) => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(registration(newEmail(), { password }))
      .expect(400);
    expect(errorOf(res).details).toEqual([expect.objectContaining({ field: 'password', code })]);
  });

  it('rejects unknown fields (no mass assignment)', async () => {
    const res = await http()
      .post('/api/v1/auth/register')
      .send(registration(newEmail(), { status: 'ACTIVE', emailVerifiedAt: '2026-01-01' }))
      .expect(400);
    expect(errorOf(res).code).toBe('VALIDATION_FAILED');
  });

  it('stores an argon2id hash, never the password', async () => {
    const email = await signUp(newEmail(), false);
    const [row] = await sql<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE email = $1',
      [email],
    );
    expect(row!.password_hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(row!.password_hash).not.toContain(PASSWORD);
  });
});

describe('M01-F02 verify email', () => {
  it('AC1: a valid link verifies once; reuse is refused', async () => {
    const email = await signUp(newEmail(), false);
    const token = mail.token('verify_email', email);
    await http()
      .post('/api/v1/auth/verify-email')
      .send({ token })
      .expect(200, { status: 'verified' });
    const [row] = await sql<{ email_verified_at: Date | null }>(
      'SELECT email_verified_at FROM users WHERE email = $1',
      [email],
    );
    expect(row!.email_verified_at).toBeInstanceOf(Date);
    const reuse = await http().post('/api/v1/auth/verify-email').send({ token }).expect(400);
    expect(errorOf(reuse).code).toBe('TOKEN_INVALID');
  });

  it('AC2: an expired link is refused; a new one can be requested (3 per hour)', async () => {
    const email = await signUp(newEmail(), false);
    const token = mail.token('verify_email', email);
    await sql(
      `UPDATE email_verification_tokens SET expires_at = created_at + interval '1 millisecond'`,
    );
    expect(
      errorOf(await http().post('/api/v1/auth/verify-email').send({ token }).expect(400)).code,
    ).toBe('TOKEN_INVALID');

    for (let i = 0; i < 3; i++) {
      await http().post('/api/v1/auth/verify-email/resend').send({ email }).expect(202);
    }
    await http().post('/api/v1/auth/verify-email/resend').send({ email }).expect(429);
    const fresh = mail.token('verify_email', email);
    expect(fresh).not.toBe(token);
    await http().post('/api/v1/auth/verify-email').send({ token: fresh }).expect(200);
  });

  it('resend answers the same for unknown addresses', async () => {
    await http()
      .post('/api/v1/auth/verify-email/resend')
      .send({ email: newEmail() })
      .expect(202, { status: 'accepted' });
    expect(mail.sent).toHaveLength(0);
  });

  it('AC3: an unverified user is refused restricted operations, but profile works', async () => {
    const email = await signUp(newEmail(), false);
    const session = await login(email);
    const res = await http().post('/api/v1/__test/restricted').set(as(session)).expect(403);
    expect(errorOf(res).code).toBe('EMAIL_NOT_VERIFIED');
    const me = await http().get('/api/v1/me').set(as(session)).expect(200);
    expect(me.body).toMatchObject({ email, emailVerified: false });

    await http()
      .post('/api/v1/auth/verify-email')
      .send({ token: mail.token('verify_email', email) })
      .expect(200);
    await http().post('/api/v1/__test/restricted').set(as(session)).expect(200);
  });

  it('token hashes are stored, never the token', async () => {
    const email = await signUp(newEmail(), false);
    const token = mail.token('verify_email', email);
    const rows = await sql<{ token_hash: string }>(
      'SELECT token_hash FROM email_verification_tokens',
    );
    expect(rows.some((r) => r.token_hash.includes(token))).toBe(false);
  });
});

describe('M01-F03 sign in / sign out', () => {
  it('AC1: creates a Redis session in an httpOnly SameSite=Lax cookie', async () => {
    const email = await signUp();
    const res = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    const header = (res.headers['set-cookie'] as unknown as string[]).find((c) =>
      c.startsWith('sid='),
    )!;
    expect(header).toMatch(/HttpOnly/);
    expect(header).toMatch(/SameSite=Lax/);
    expect(header).toMatch(/Path=\//);
    expect(res.body).toMatchObject({ user: { email, emailVerified: true } });
    expect((res.body as { csrfToken: unknown }).csrfToken).toMatch(/^[\w-]{43}$/);
    expect(await redis.keys('sess:*')).toHaveLength(1);
    // Only the hash of the session ID is a key; the cookie value is not.
    const sid = sessionCookie(res).split('=')[1]!;
    expect(await redis.exists(`sess:${sid}`)).toBe(0);
  });

  it('AC2: wrong password and unknown email give the same error in similar time', async () => {
    const email = await signUp();
    const time = async (body: object) => {
      const start = performance.now();
      const res = await http().post('/api/v1/auth/login').send(body).expect(401);
      return { ms: performance.now() - start, body: res.body as unknown };
    };
    const wrong = await time({ email, password: 'not-the-password-1' });
    const unknown = await time({ email: newEmail(), password: 'not-the-password-1' });
    expect(errorOf({ body: wrong.body } as request.Response).code).toBe('INVALID_CREDENTIALS');
    expect(errorOf({ body: unknown.body } as request.Response).message).toBe(
      errorOf({ body: wrong.body } as request.Response).message,
    );
    // Both paths run one argon2 verification; allow generous jitter.
    expect(Math.max(wrong.ms, unknown.ms) / Math.min(wrong.ms, unknown.ms)).toBeLessThan(4);
  });

  it('AC3: 5 failures for one email+IP lock sign-in for the window and audit the lock', async () => {
    const email = await signUp();
    for (let i = 0; i < 5; i++) {
      await http()
        .post('/api/v1/auth/login')
        .send({ email, password: `wrong-password-${i}` })
        .expect(401);
    }
    const locked = await http()
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(429);
    expect(Number(locked.headers['retry-after'])).toBeGreaterThan(0);
    const events = await sql<{ action: string; ip_hash: string | null }>(
      `SELECT action, ip_hash FROM audit_events WHERE entity_id = (SELECT id FROM users WHERE email = $1) AND action LIKE 'auth.login_%' ORDER BY at`,
      [email],
    );
    expect(events.map((e) => e.action)).toEqual([
      'auth.login_failed',
      'auth.login_failed',
      'auth.login_failed',
      'auth.login_failed',
      'auth.login_locked',
    ]);
    expect(events[0]!.ip_hash).toMatch(/^[0-9a-f]{64}$/); // hashed, never the raw address
  });

  it('a successful sign-in clears earlier failures', async () => {
    const email = await signUp();
    for (let i = 0; i < 4; i++) {
      await http()
        .post('/api/v1/auth/login')
        .send({ email, password: 'wrong-password' })
        .expect(401);
    }
    await login(email);
    for (let i = 0; i < 4; i++) {
      await http()
        .post('/api/v1/auth/login')
        .send({ email, password: 'wrong-password' })
        .expect(401);
    }
    await login(email);
  });

  it('AC4: sign-out deletes the session; replaying the cookie gives 401', async () => {
    const session = await login(await signUp());
    const res = await http().post('/api/v1/auth/logout').set(as(session)).expect(204);
    expect((res.headers['set-cookie'] as unknown as string[])[0]).toMatch(
      /^sid=;.*Expires=Thu, 01 Jan 1970/,
    );
    await http().get('/api/v1/me').set(as(session)).expect(401);
  });

  it('AC5: sign out of all devices deletes every session', async () => {
    const email = await signUp();
    const a = await login(email);
    const b = await login(email);
    await http().post('/api/v1/auth/logout-all').set(as(a)).expect(204);
    await http().get('/api/v1/me').set(as(a)).expect(401);
    await http().get('/api/v1/me').set(as(b)).expect(401);
    expect(await redis.keys('sess:*')).toHaveLength(0);
  });

  it('rotates the session ID on every sign-in', async () => {
    const email = await signUp();
    const a = await login(email);
    const b = await login(email);
    expect(a.cookie).not.toBe(b.cookie);
  });
});

describe('CSRF (architecture §12)', () => {
  it('refuses a state-changing request with a session but without the token', async () => {
    const session = await login(await signUp());
    const res = await http()
      .patch('/api/v1/me')
      .set('Cookie', session.cookie)
      .send({ fullName: 'X Y' })
      .expect(403);
    expect(errorOf(res).code).toBe('CSRF_FAILED');
    await http()
      .patch('/api/v1/me')
      .set({ Cookie: session.cookie, 'X-CSRF-Token': 'forged' })
      .send({ fullName: 'X Y' })
      .expect(403);
  });

  it('refuses a foreign Origin even without a session (login CSRF)', async () => {
    const email = await signUp();
    const res = await http()
      .post('/api/v1/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email, password: PASSWORD })
      .expect(403);
    expect(errorOf(res).code).toBe('CSRF_FAILED');
    await http()
      .post('/api/v1/auth/login')
      .set('Origin', 'http://web.test')
      .send({ email, password: PASSWORD })
      .expect(200);
  });

  it('GET /auth/csrf returns the session token; reads need no token', async () => {
    const session = await login(await signUp());
    const res = await http().get('/api/v1/auth/csrf').set('Cookie', session.cookie).expect(200);
    expect(res.body).toEqual({ csrfToken: session.csrf });
    await http().get('/api/v1/auth/csrf').expect(401);
  });
});

describe('M01-F04 password reset', () => {
  it('AC1: identical response whether or not the account exists', async () => {
    const email = await signUp();
    const known = await http().post('/api/v1/auth/password/forgot').send({ email }).expect(202);
    const unknown = await http()
      .post('/api/v1/auth/password/forgot')
      .send({ email: newEmail() })
      .expect(202);
    expect(known.body).toEqual(unknown.body);
    expect(mail.sent.filter((m) => m.template === 'password_reset')).toHaveLength(1);
  });

  it('AC2: a valid token sets the password, revokes every session and notifies', async () => {
    const email = await signUp();
    const session = await login(email);
    await http().post('/api/v1/auth/password/forgot').send({ email }).expect(202);
    const token = mail.token('password_reset', email);
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'brand-new-lantern-77' })
      .expect(204);

    await http().get('/api/v1/me').set(as(session)).expect(401);
    expect(mail.last('password_changed', email)).toBeDefined();
    await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(401);
    await login(email, 'brand-new-lantern-77');
    // Single use.
    const reuse = await http()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'another-lantern-88' })
      .expect(400);
    expect(errorOf(reuse).code).toBe('TOKEN_INVALID');
  });

  it('a reset token expires after 30 minutes', async () => {
    const email = await signUp();
    await http().post('/api/v1/auth/password/forgot').send({ email }).expect(202);
    const [row] = await sql<{ minutes: number }>(
      `SELECT round(extract(epoch FROM expires_at - created_at) / 60)::int AS minutes FROM password_reset_tokens`,
    );
    expect(row!.minutes).toBe(30);
    await sql(
      `UPDATE password_reset_tokens SET expires_at = created_at + interval '1 millisecond'`,
    );
    const token = mail.token('password_reset', email);
    await http()
      .post('/api/v1/auth/password/reset')
      .send({ token, password: 'brand-new-lantern-77' })
      .expect(400);
  });

  it('limits reset requests to 3 per hour per email', async () => {
    const email = newEmail();
    for (let i = 0; i < 3; i++)
      await http().post('/api/v1/auth/password/forgot').send({ email }).expect(202);
    await http().post('/api/v1/auth/password/forgot').send({ email }).expect(429);
  });

  it('AC3: no token appears in audit records', async () => {
    const email = await signUp();
    await http().post('/api/v1/auth/password/forgot').send({ email }).expect(202);
    const token = mail.token('password_reset', email);
    const rows = await sql<{ dump: string }>(
      `SELECT row_to_json(a)::text AS dump FROM audit_events a`,
    );
    expect(rows.some((r) => r.dump.includes(token))).toBe(false);
  });
});

describe('M01-F05 session expiry and revocation', () => {
  it('AC1: a session idle longer than the timeout gives 401 and is deleted', async () => {
    const session = await login(await signUp());
    const [key] = await redis.keys('sess:*');
    await redis.hset(key!, 'lastSeenAt', Date.now() - 8 * 24 * 3600 * 1000);
    await http().get('/api/v1/me').set(as(session)).expect(401);
    expect(await redis.exists(key!)).toBe(0);
  });

  it('a session older than the absolute timeout is refused even if active', async () => {
    const session = await login(await signUp());
    const [key] = await redis.keys('sess:*');
    await redis.hset(key!, 'createdAt', Date.now() - 31 * 24 * 3600 * 1000);
    await http().get('/api/v1/me').set(as(session)).expect(401);
  });

  it('the Redis TTL follows the idle timeout', async () => {
    await login(await signUp());
    const [key] = await redis.keys('sess:*');
    const ttl = await redis.ttl(key!);
    expect(ttl).toBeGreaterThan(7 * 24 * 3600 - 60);
    expect(ttl).toBeLessThanOrEqual(7 * 24 * 3600);
  });

  it('AC2: a suspended user is stopped at the next request', async () => {
    const email = await signUp();
    const session = await login(email);
    await http().get('/api/v1/me').set(as(session)).expect(200);
    await sql(`UPDATE users SET status = 'SUSPENDED' WHERE email = $1`, [email]);
    await http().get('/api/v1/me').set(as(session)).expect(401);
    await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(401);
  });
});

describe('M01-F07 profile', () => {
  it('AC1: a profile change is saved and audited without contact values', async () => {
    const email = await signUp();
    const session = await login(email);
    const res = await http()
      .patch('/api/v1/me')
      .set(as(session))
      .send({ fullName: 'Mona A. Adel', phone: '+20 100-123-4567', locale: 'ar' })
      .expect(200);
    expect(res.body).toMatchObject({
      fullName: 'Mona A. Adel',
      phone: '+201001234567',
      locale: 'ar',
    });
    const [event] = await sql<{ changes: unknown }>(
      `SELECT changes FROM audit_events WHERE action = 'user.profile_updated' AND actor_user_id = (SELECT id FROM users WHERE email = $1)`,
      [email],
    );
    expect(event!.changes).toEqual({ fields: ['fullName', 'phone', 'locale'], locale: 'ar' });
  });

  it('AC2: on email change the old address stays active until the new one is verified', async () => {
    const email = await signUp();
    const target = newEmail();
    const session = await login(email);
    await http()
      .post('/api/v1/me/email')
      .set(as(session))
      .send({ newEmail: target, currentPassword: PASSWORD })
      .expect(202);
    expect(mail.last('email_change_requested', email)).toBeDefined();

    await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(200);
    await http()
      .post('/api/v1/auth/verify-email')
      .send({ token: mail.token('verify_email', target) })
      .expect(200);

    expect(mail.last('email_changed', email)).toBeDefined();
    await http().post('/api/v1/auth/login').send({ email, password: PASSWORD }).expect(401);
    const me = await http()
      .get('/api/v1/me')
      .set(as(await login(target)))
      .expect(200);
    expect(me.body).toMatchObject({ email: target, emailVerified: true });
  });

  it('email change requires the current password and hides whether an address is taken', async () => {
    const email = await signUp();
    const other = await signUp();
    const session = await login(email);
    await http()
      .post('/api/v1/me/email')
      .set(as(session))
      .send({ newEmail: newEmail(), currentPassword: 'wrong-password-1' })
      .expect(400);
    mail.clear();
    await http()
      .post('/api/v1/me/email')
      .set(as(session))
      .send({ newEmail: other, currentPassword: PASSWORD })
      .expect(202);
    expect(mail.last('verify_email', other)).toBeUndefined();
  });

  it('password change requires the current password and signs out other devices only', async () => {
    const email = await signUp();
    const here = await login(email);
    const elsewhere = await login(email);
    const wrong = await http()
      .post('/api/v1/me/password')
      .set(as(here))
      .send({ currentPassword: 'wrong-password-1', newPassword: 'brand-new-lantern-77' })
      .expect(400);
    expect(errorOf(wrong).details).toEqual([expect.objectContaining({ field: 'currentPassword' })]);
    await http()
      .post('/api/v1/me/password')
      .set(as(here))
      .send({ currentPassword: PASSWORD, newPassword: 'brand-new-lantern-77' })
      .expect(204);
    await http().get('/api/v1/me').set(as(here)).expect(200);
    await http().get('/api/v1/me').set(as(elsewhere)).expect(401);
    expect(mail.last('password_changed', email)).toBeDefined();
  });

  it('GET /me without a session is 401', async () => {
    const res = await http().get('/api/v1/me').expect(401);
    expect(errorOf(res).code).toBe('UNAUTHENTICATED');
  });
});

describe('audit trail is append-only for the API role', () => {
  it('app_user cannot update or delete audit events', async () => {
    const client = new pg.Client({ connectionString: db.appUrl });
    await client.connect();
    try {
      await expect(client.query(`UPDATE audit_events SET action = 'x'`)).rejects.toThrow(
        /permission denied/,
      );
      await expect(client.query('DELETE FROM audit_events')).rejects.toThrow(/permission denied/);
    } finally {
      await client.end();
    }
  });
});
