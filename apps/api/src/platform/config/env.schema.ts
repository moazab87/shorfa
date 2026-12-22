import { z } from 'zod';

/** `"true"` / `"false"` strings only; `z.coerce.boolean()` would turn `"false"` into `true`. */
const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

/**
 * Every environment variable the API and worker read. Validated once at start-up; the process
 * exits with a readable error when anything is missing or malformed (fail fast).
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  OPENAPI_UI_ENABLED: booleanString.optional(),
  /** Reverse-proxy hops in front of the API (0 locally, 1 behind Caddy). */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),

  REDIS_URL: z.url({ protocol: /^rediss?$/ }),

  /** Runtime connection as app_user (RLS enforced). Migrations use MIGRATION_DATABASE_URL. */
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).max(600_000).default(10_000),

  S3_ENDPOINT: z.url({ protocol: /^https?$/ }),
  S3_REGION: z.string().min(1).default('us-east-1'),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_FORCE_PATH_STYLE: booleanString.default(true),
});

export type Env = z.infer<typeof envSchema>;
