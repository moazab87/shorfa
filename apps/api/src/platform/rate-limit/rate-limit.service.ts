import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InjectRedis } from '../redis/redis.module.js';
import { type Redis } from 'ioredis';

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
}
