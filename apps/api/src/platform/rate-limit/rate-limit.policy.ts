import { z } from 'zod';

export interface RateLimitPolicy {
  limit: number;
  windowSeconds: number;
}

const overrideSchema = z
  .string()
  .regex(/^\d+\/\d+$/, 'expected "<limit>/<windowSeconds>"')
  .transform((value) => {
    const [limit, windowSeconds] = value.split('/').map(Number) as [number, number];
    return { limit, windowSeconds };
  })
  .refine((p) => p.limit > 0 && p.windowSeconds > 0, 'limit and window must be positive');

/**
 * A policy's values are configuration, not code (spec §22): the default given at the call site
 * can be overridden with `RATE_LIMIT_<NAME>=<limit>/<windowSeconds>`, e.g.
 * `RATE_LIMIT_LOGIN=5/900`. A malformed override fails loudly instead of silently disabling a limit.
 */
export function resolvePolicy(
  name: string,
  defaults: RateLimitPolicy,
  env: NodeJS.ProcessEnv = process.env,
): RateLimitPolicy {
  const raw = env[`RATE_LIMIT_${name.toUpperCase()}`];
  if (raw === undefined) return defaults;
  const parsed = overrideSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid RATE_LIMIT_${name.toUpperCase()}: ${parsed.error.issues[0]?.message}`);
  }
  return parsed.data;
}
