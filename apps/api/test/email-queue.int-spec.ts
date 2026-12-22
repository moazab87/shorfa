import { type NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { type StartedRedisContainer } from '@testcontainers/redis';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BullMqMailer } from '../src/platform/mail/bullmq-mailer.js';
import { AppConfigModule } from '../src/platform/config/app-config.module.js';
import { EmailWorker } from '../src/platform/mail/email-worker.js';
import { startRedis } from './support/redis-container.js';
import { TEST_ENV } from './support/test-app.js';

let redis: StartedRedisContainer;
let mailpit: StartedTestContainer;
let app: NestExpressApplication;
let api: string;

interface MailpitList {
  messages: { ID: string; Subject: string; To: { Address: string }[] }[];
}

async function waitForMessage(to: string): Promise<MailpitList['messages'][number]> {
  for (let i = 0; i < 50; i++) {
    const list = (await (await fetch(`${api}/api/v1/messages`)).json()) as MailpitList;
    const found = list.messages.find((m) => m.To.some((t) => t.Address === to));
    if (found) return found;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error(`no email to ${to}`);
}

beforeAll(async () => {
  [redis, mailpit] = await Promise.all([
    startRedis(),
    // Same image as compose.yaml.
    new GenericContainer('axllent/mailpit:v1.35.1')
      .withExposedPorts(1025, 8025)
      .withWaitStrategy(Wait.forHttp('/livez', 8025))
      .start(),
  ]);
  api = `http://${mailpit.getHost()}:${mailpit.getMappedPort(8025)}`;
  Object.assign(process.env, {
    ...TEST_ENV,
    REDIS_URL: redis.getConnectionUrl(),
    DATABASE_URL: 'postgresql://app_user:unused@127.0.0.1:9/shorfa',
    S3_ENDPOINT: 'http://127.0.0.1:9',
    SMTP_HOST: mailpit.getHost(),
    SMTP_PORT: String(mailpit.getMappedPort(1025)),
  });
  const moduleRef = await Test.createTestingModule({
    imports: [AppConfigModule.forRoot()],
    providers: [BullMqMailer, EmailWorker],
  }).compile();
  app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  await app.init();
});

afterAll(async () => {
  await app?.close();
  await Promise.all([redis?.stop(), mailpit?.stop()]);
});

describe('email queue (API → BullMQ → worker → SMTP)', () => {
  it('delivers a queued template in the recipient language', async () => {
    await app.get(BullMqMailer).send({
      template: 'password_reset',
      to: 'mona@example.test',
      locale: 'ar',
      params: { name: 'منى', link: 'http://web.test/ar/reset-password#token=abc' },
    });
    const message = await waitForMessage('mona@example.test');
    expect(message.Subject).toBe('إعادة تعيين كلمة المرور في شُرفة');
    const body = (await (await fetch(`${api}/api/v1/message/${message.ID}`)).json()) as {
      Text: string;
      From: { Address: string };
    };
    expect(body.Text).toContain('http://web.test/ar/reset-password#token=abc');
    expect(body.From.Address).toBe('no-reply@shorfa.test');
  });
});
