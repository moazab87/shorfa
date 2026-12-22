import { type DynamicModule, Module } from '@nestjs/common';
import { AppConfigModule } from './platform/config/app-config.module.js';
import { LoggingModule } from './platform/logging/logging.module.js';
import { EmailWorker } from './platform/mail/email-worker.js';
import { RedisModule } from './platform/redis/redis.module.js';

/** Root module of the worker entrypoint: queue processors (ADR-0007). */
@Module({})
export class WorkerModule {
  static forRoot(): DynamicModule {
    return {
      module: WorkerModule,
      imports: [AppConfigModule.forRoot(), LoggingModule, RedisModule],
      providers: [EmailWorker],
    };
  }
}
