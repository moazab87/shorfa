import { describe, expect, it } from 'vitest';
import { envSchema } from './env.schema.js';

const valid = {
  REDIS_URL: 'redis://127.0.0.1:6379',
  DATABASE_URL: 'postgresql://app_user:secret@127.0.0.1:5432/shorfa',
  WEB_BASE_URL: 'http://localhost:3000',
  AUDIT_HASH_SECRET: 'x'.repeat(32),
  SMTP_HOST: '127.0.0.1',
  MAIL_FROM: 'Shorfa <no-reply@shorfa.local>',
  S3_ENDPOINT: 'http://127.0.0.1:8333',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
};

describe('envSchema', () => {
  it('splits CSRF_EXTRA_ORIGINS', () => {
    expect(
      envSchema.parse({ ...valid, CSRF_EXTRA_ORIGINS: 'https://a.test, https://b.test' })
        .CSRF_EXTRA_ORIGINS,
    ).toEqual(['https://a.test', 'https://b.test']);
  });

  it('applies defaults', () => {
    expect(envSchema.parse(valid)).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 3001,
      LOG_LEVEL: 'info',
      TRUST_PROXY_HOPS: 0,
      S3_FORCE_PATH_STYLE: true,
      DATABASE_POOL_MAX: 10,
      DATABASE_STATEMENT_TIMEOUT_MS: 10_000,
      SESSION_IDLE_TIMEOUT_SECONDS: 604_800,
      SESSION_ABSOLUTE_TIMEOUT_SECONDS: 2_592_000,
      ARGON2_MEMORY_KIB: 19_456,
      ARGON2_PASSES: 2,
      SMTP_PORT: 587,
      SMTP_SECURE: false,
      CSRF_EXTRA_ORIGINS: [],
    });
  });

  it('parses "false" as false (no truthy-string trap)', () => {
    expect(envSchema.parse({ ...valid, S3_FORCE_PATH_STYLE: 'false' }).S3_FORCE_PATH_STYLE).toBe(
      false,
    );
  });

  it.each([
    ['missing REDIS_URL', { ...valid, REDIS_URL: undefined }],
    ['non-redis REDIS_URL', { ...valid, REDIS_URL: 'http://x' }],
    ['missing DATABASE_URL', { ...valid, DATABASE_URL: undefined }],
    ['non-postgres DATABASE_URL', { ...valid, DATABASE_URL: 'mysql://x@y/z' }],
    ['zero pool size', { ...valid, DATABASE_POOL_MAX: '0' }],
    ['short audit secret', { ...valid, AUDIT_HASH_SECRET: 'short' }],
    ['weak argon2 memory', { ...valid, ARGON2_MEMORY_KIB: '1024' }],
    ['bad extra origin', { ...valid, CSRF_EXTRA_ORIGINS: 'not a url' }],
    ['bad port', { ...valid, API_PORT: '70000' }],
    ['empty secret', { ...valid, S3_SECRET_ACCESS_KEY: '' }],
    ['boolean typo', { ...valid, S3_FORCE_PATH_STYLE: 'yes' }],
  ])('rejects %s', (_name, env) => {
    expect(envSchema.safeParse(env).success).toBe(false);
  });
});
