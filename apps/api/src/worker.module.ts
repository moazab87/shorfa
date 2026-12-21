import { type DynamicModule, Module } from '@nestjs/common';
import { AppConfigModule } from './platform/config/app-config.module.js';
import { LoggingModule } from './platform/logging/logging.module.js';
import { RedisModule } from './platform/redis/redis.module.js';

/** Root module of the worker entrypoint. Queues and processors are added from slice F7. */
@Module({})
export class WorkerModule {
  static forRoot(): DynamicModule {
    return {
      module: WorkerModule,
      imports: [AppConfigModule.forRoot(), LoggingModule, RedisModule],
    };
  }
}
