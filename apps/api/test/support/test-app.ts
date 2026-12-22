import { type NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureHttpApp } from '../../src/platform/http-app.js';
import { ProbeController } from './probe.controller.js';

export interface TestEnv {
  redisUrl: string;
  /** Defaults to an unreachable endpoint, so storage readiness reports `down`. */
  s3Endpoint?: string;
  /** Defaults to an unreachable server, so database readiness reports `down`. */
  databaseUrl?: string;
}

/** Boots the real AppModule (config, logging, filter, pipe, guard) plus the probe controller. */
export async function createTestApp(env: TestEnv): Promise<NestExpressApplication> {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    OPENAPI_UI_ENABLED: 'false',
    REDIS_URL: env.redisUrl,
    DATABASE_URL: env.databaseUrl ?? 'postgresql://app_user:unused@127.0.0.1:9/shorfa',
    S3_ENDPOINT: env.s3Endpoint ?? 'http://127.0.0.1:9',
    S3_ACCESS_KEY_ID: 'test',
    S3_SECRET_ACCESS_KEY: 'test-secret',
  });
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot()],
    controllers: [ProbeController],
  }).compile();
  const app = configureHttpApp(
    moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true }),
  );
  await app.init();
  return app;
}
