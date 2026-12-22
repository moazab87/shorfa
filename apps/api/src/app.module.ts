import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { AppConfigModule } from './platform/config/app-config.module.js';
import { DatabaseModule } from './platform/database/database.module.js';
import { HttpErrorFilter } from './platform/errors/http-error.filter.js';
import { IdempotencyModule } from './platform/idempotency/idempotency.module.js';
import { LoggingModule } from './platform/logging/logging.module.js';
import { RateLimitGuard } from './platform/rate-limit/rate-limit.guard.js';
import { RateLimitModule } from './platform/rate-limit/rate-limit.module.js';
import { RedisModule } from './platform/redis/redis.module.js';
import { StorageModule } from './platform/storage/storage.module.js';
import { SystemModule } from './platform/system/system.module.js';
import { createValidationPipe } from './platform/validation/validation.pipe.js';

/** Root module of the HTTP entrypoint. Domain modules are added slice by slice. */
@Module({})
export class AppModule {
  static forRoot(): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AppConfigModule.forRoot(),
        LoggingModule,
        DatabaseModule,
        RedisModule,
        StorageModule,
        RateLimitModule,
        IdempotencyModule,
        SystemModule,
      ],
      providers: [
        { provide: APP_FILTER, useClass: HttpErrorFilter },
        { provide: APP_PIPE, useFactory: createValidationPipe },
        { provide: APP_GUARD, useExisting: RateLimitGuard },
      ],
    };
  }
}
