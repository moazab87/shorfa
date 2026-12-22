import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InjectRedis } from '../redis/redis.module.js';
import { type Redis } from 'ioredis';
import { AppException } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-codes.js';
import { type RateLimitPolicy } from './rate-limit.policy.js';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** Seconds until the oldest counted hit leaves the window (0 when allowed). */
  retryAfterSeconds: number;
}

/**
 * Sliding-window log in a Redis sorted set, atomic in one Lua script:
 * drop hits older than the window, count, and record this hit only if under the limit.
 */
const SLIDING_WINDOW = `
local key, now, window, limit, member = KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2]), tonumber(ARGV[3]), ARGV[4]
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
if count < limit then
  redis.call('ZADD', key, now, member)
  redis.call('PEXPIRE', key, window)
  return {1, limit - count - 1, 0}
end
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
return {0, 0, tonumber(oldest[2]) + window - now}
`;

/** Counts hits in the window without recording one (for "failures only" limits such as sign-in). */
const PEEK = `
local key, now, window = KEYS[1], tonumber(ARGV[1]), tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', key, 0, now - window)
local count = redis.call('ZCARD', key)
local oldest = redis.call('ZRANGE', key, 0, 0, 'WITHSCORES')
local retry = 0
if oldest[2] then retry = tonumber(oldest[2]) + window - now end
return {count, retry}
`;

@Injectable()
export class RateLimitService {
  constructor(@InjectRedis() private readonly redis: Redis) {}

  async hit(key: string, limit: number, windowSeconds: number): Promise<RateLimitResult> {
    const windowMs = windowSeconds * 1000;
    const [allowed, remaining, retryMs] = (await this.redis.eval(
      SLIDING_WINDOW,
      1,
      `rl:${key}`,
      Date.now(),
      windowMs,
      limit,
      randomUUID(),
    )) as [number, number, number];
    return {
      allowed: allowed === 1,
      remaining,
      retryAfterSeconds: Math.max(0, Math.ceil(retryMs / 1000)),
    };
  }

  async peek(
    key: string,
    windowSeconds: number,
  ): Promise<{ count: number; retryAfterSeconds: number }> {
    const [count, retryMs] = (await this.redis.eval(
      PEEK,
      1,
      `rl:${key}`,
      Date.now(),
      windowSeconds * 1000,
    )) as [number, number];
    return { count, retryAfterSeconds: Math.max(0, Math.ceil(retryMs / 1000)) };
  }

  async reset(key: string): Promise<void> {
    await this.redis.del(`rl:${key}`);
  }

  /**
   * Programmatic limit for keys the guard cannot see (per email, per account). Throws
   * `429 RATE_LIMITED` with `Retry-After` when exceeded.
   */
  async consume(key: string, policy: RateLimitPolicy): Promise<void> {
    const result = await this.hit(key, policy.limit, policy.windowSeconds);
    if (!result.allowed) throw rateLimited(result.retryAfterSeconds);
  }
}

export function rateLimited(retryAfterSeconds: number): AppException {
  return new AppException(ErrorCode.RATE_LIMITED, 429, [], {
    'Retry-After': String(retryAfterSeconds),
  });
}
