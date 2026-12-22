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

  /** Public origin of the web app: links in emails and the CSRF Origin allow-list. */
  WEB_BASE_URL: z.url({ protocol: /^https?$/ }),
  /** Extra origins allowed to send state-changing requests (comma-separated), e.g. a preview URL. */
  CSRF_EXTRA_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.url({ protocol: /^https?$/ }))),

  /** D01.e: idle 7 days, absolute 30 days. */
  SESSION_IDLE_TIMEOUT_SECONDS: z.coerce
    .number()
    .int()
    .min(300)
    .default(7 * 24 * 3600),
  SESSION_ABSOLUTE_TIMEOUT_SECONDS: z.coerce
    .number()
    .int()
    .min(300)
    .default(30 * 24 * 3600),
  /** `Secure` cookie flag (and the `__Host-` prefix); defaults to on in production. */
  SESSION_COOKIE_SECURE: booleanString.optional(),

  /** argon2id cost (architecture §12: tune to ~100–250 ms on the server). OWASP minimum by default. */
  ARGON2_MEMORY_KIB: z.coerce.number().int().min(19_456).default(19_456),
  ARGON2_PASSES: z.coerce.number().int().min(2).max(10).default(2),
  /** Key for hashing IP addresses and user agents in audit events (HMAC-SHA256). */
  AUDIT_HASH_SECRET: z.string().min(32),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  /** `true` = TLS from the start (port 465); `false` = STARTTLS when offered. */
  SMTP_SECURE: booleanString.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().min(3),
});

export type Env = z.infer<typeof envSchema>;
