import { describe, expect, it } from 'vitest';
import { envSchema } from './env.schema.js';

const valid = {
  REDIS_URL: 'redis://127.0.0.1:6379',
  S3_ENDPOINT: 'http://127.0.0.1:8333',
  S3_ACCESS_KEY_ID: 'key',
  S3_SECRET_ACCESS_KEY: 'secret',
};

describe('envSchema', () => {
  it('applies defaults', () => {
    expect(envSchema.parse(valid)).toMatchObject({
      NODE_ENV: 'development',
      API_PORT: 3001,
      LOG_LEVEL: 'info',
      TRUST_PROXY_HOPS: 0,
      S3_FORCE_PATH_STYLE: true,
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
    ['bad port', { ...valid, API_PORT: '70000' }],
    ['empty secret', { ...valid, S3_SECRET_ACCESS_KEY: '' }],
    ['boolean typo', { ...valid, S3_FORCE_PATH_STYLE: 'yes' }],
  ])('rejects %s', (_name, env) => {
    expect(envSchema.safeParse(env).success).toBe(false);
  });
});
