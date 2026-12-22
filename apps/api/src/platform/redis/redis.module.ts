import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { Redis } from 'ioredis';
import { AppConfig } from '../config/app-config.js';

export const REDIS = Symbol('REDIS');

/** Inject the shared Redis connection with `@InjectRedis() redis: Redis`. */
export const InjectRedis = (): ParameterDecorator => Inject(REDIS);

class RedisLifecycle implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Redis');

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  onModuleInit(): void {
    // Start-up does not fail when Redis is down: readiness reports it and requests that need it fail.
    this.redis
      .connect()
      .catch((err: unknown) => this.logger.error({ err }, 'Redis connection failed'));
  }

  async onApplicationShutdown(): Promise<void> {
    // A client that never connected (e.g. the OpenAPI generator) must not connect just to quit.
    if (this.redis.status === 'wait' || this.redis.status === 'end') {
      this.redis.disconnect();
      return;
    }
    await this.redis.quit().catch(() => this.redis.disconnect());
  }
}

@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [AppConfig],
      useFactory: (config: AppConfig) =>
        new Redis(config.get('REDIS_URL'), {
          lazyConnect: true,
          connectTimeout: 2_000,
          commandTimeout: 1_000,
          maxRetriesPerRequest: 1,
        }),
    },
    RedisLifecycle,
  ],
  exports: [REDIS],
})
export class RedisModule {}
