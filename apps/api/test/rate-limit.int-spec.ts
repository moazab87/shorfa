import { type StartedRedisContainer } from '@testcontainers/redis';
import { Redis } from 'ioredis';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RateLimitService } from '../src/platform/rate-limit/rate-limit.service.js';
import { startRedis } from './support/redis-container.js';

let container: StartedRedisContainer;
let redis: Redis;
let limiter: RateLimitService;

beforeAll(async () => {
  container = await startRedis();
  redis = new Redis(container.getConnectionUrl());
  limiter = new RateLimitService(redis);
});

afterAll(async () => {
  await redis?.quit();
  await container?.stop();
});

describe('RateLimitService (real Redis)', () => {
  it('counts within a sliding window and reports when to retry', async () => {
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await limiter.hit('seq', 3, 60));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results.map((r) => r.remaining)).toEqual([2, 1, 0, 0]);
    expect(results[3]?.retryAfterSeconds).toBeGreaterThan(0);
    expect(results[3]?.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it('never lets concurrent hits exceed the limit (atomic)', async () => {
    const results = await Promise.all(
      Array.from({ length: 25 }, () => limiter.hit('burst', 5, 60)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });

  it('frees capacity once hits leave the window', async () => {
    expect((await limiter.hit('expiring', 1, 1)).allowed).toBe(true);
    expect((await limiter.hit('expiring', 1, 1)).allowed).toBe(false);
    await new Promise((r) => setTimeout(r, 1100));
    expect((await limiter.hit('expiring', 1, 1)).allowed).toBe(true);
  });

  it('keeps separate keys independent', async () => {
    expect((await limiter.hit('a', 1, 60)).allowed).toBe(true);
    expect((await limiter.hit('b', 1, 60)).allowed).toBe(true);
  });
});
