import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';

/** Same Redis version as compose.yaml, so tests run against what development uses. */
export function startRedis(): Promise<StartedRedisContainer> {
  return new RedisContainer('redis:8.8.6').start();
}
