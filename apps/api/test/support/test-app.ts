import { type NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module.js';
import { configureHttpApp } from '../../src/platform/http-app.js';
import { Mailer } from '../../src/platform/mail/mail.types.js';
import { CapturingMailer } from './capturing-mailer.js';
import { ProbeController } from './probe.controller.js';

/** Environment every test app needs besides the URLs (values are test-only). */
export const TEST_ENV = {
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  OPENAPI_UI_ENABLED: 'false',
  S3_ACCESS_KEY_ID: 'test',
  S3_SECRET_ACCESS_KEY: 'test-secret',
  WEB_BASE_URL: 'http://web.test',
  AUDIT_HASH_SECRET: 'test-audit-hash-secret-0123456789abcdef',
  SMTP_HOST: '127.0.0.1',
  MAIL_FROM: 'Shorfa <no-reply@shorfa.test>',
};

export interface TestEnv {
  redisUrl: string;
  /** Defaults to an unreachable endpoint, so storage readiness reports `down`. */
  s3Endpoint?: string;
  /** Defaults to an unreachable server, so database readiness reports `down`. */
  databaseUrl?: string;
  mailer?: CapturingMailer;
}

/** Boots the real AppModule (config, logging, filter, pipe, guard) plus the probe controller. */
export async function createTestApp(env: TestEnv): Promise<NestExpressApplication> {
  Object.assign(process.env, {
    ...TEST_ENV,
    REDIS_URL: env.redisUrl,
    DATABASE_URL: env.databaseUrl ?? 'postgresql://app_user:unused@127.0.0.1:9/shorfa',
    S3_ENDPOINT: env.s3Endpoint ?? 'http://127.0.0.1:9',
  });
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot()],
    controllers: [ProbeController],
  })
    .overrideProvider(Mailer)
    .useValue(env.mailer ?? new CapturingMailer())
    .compile();
  const app = configureHttpApp(
    moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true }),
  );
  await app.init();
  return app;
}
