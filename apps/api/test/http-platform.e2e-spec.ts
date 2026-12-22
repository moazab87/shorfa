import { type NestExpressApplication } from '@nestjs/platform-express';
import { type StartedRedisContainer } from '@testcontainers/redis';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { errorEnvelopeSchema } from '../src/platform/errors/error-envelope.js';
import { startRedis } from './support/redis-container.js';
import { createTestApp } from './support/test-app.js';

let redis: StartedRedisContainer;
let app: NestExpressApplication;
const http = () => request(app.getHttpServer());

/** Every error response must match the published envelope; parsing asserts that too. */
const errorOf = (res: request.Response) => errorEnvelopeSchema.parse(res.body).error;

beforeAll(async () => {
  redis = await startRedis();
  app = await createTestApp({ redisUrl: redis.getConnectionUrl() });
});

afterAll(async () => {
  await app?.close();
  await redis?.stop();
});

describe('health', () => {
  it('GET /health/live is 200 outside /api/v1', async () => {
    const res = await http().get('/health/live').expect(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('GET /health/ready is 503 and names the failing dependency', async () => {
    const res = await http().get('/health/ready').expect(503);
    expect(res.body).toEqual({
      status: 'unavailable',
      checks: { database: 'down', redis: 'up', storage: 'down' },
    });
  });
});

describe('error envelope', () => {
  it('404 in Arabic by default, with a request ID matching the response header', async () => {
    const res = await http().get('/api/v1/nope').expect(404);
    expect(res.headers['content-language']).toBe('ar');
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'العنصر المطلوب غير موجود.',
        details: [],
        requestId: res.headers['x-request-id'],
      },
    });
  });

  it('follows Accept-Language and reuses a well-formed X-Request-Id', async () => {
    const res = await http()
      .get('/api/v1/nope')
      .set('Accept-Language', 'en-US,en;q=0.9')
      .set('X-Request-Id', 'web-req-12345')
      .expect(404);
    expect(errorOf(res).message).toBe('The requested item was not found.');
    expect(errorOf(res).requestId).toBe('web-req-12345');
  });

  it('500 never leaks internal details', async () => {
    const res = await http().get('/api/v1/__test/boom').expect(500);
    expect(errorOf(res).code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('hunter2');
  });

  it('AppException keeps its code and details', async () => {
    const res = await http().get('/api/v1/__test/conflict').expect(409);
    expect(errorOf(res)).toMatchObject({ code: 'CONFLICT', details: [{ code: 'already_exists' }] });
  });

  it('malformed JSON is a 400 envelope, not a 500', async () => {
    const res = await http()
      .post('/api/v1/__test/echo')
      .set('Content-Type', 'application/json')
      .send('{"name":')
      .expect(400);
    expect(errorOf(res).code).toBe('BAD_REQUEST');
  });
});

describe('validation', () => {
  it('accepts a valid body', async () => {
    await http()
      .post('/api/v1/__test/echo')
      .send({ name: 'Shorfa', amount: '10000.00' })
      .expect(201, { name: 'Shorfa', amount: '10000.00' });
  });

  it('rejects unknown fields and reports each problem by field', async () => {
    const res = await http()
      .post('/api/v1/__test/echo')
      .send({ name: 'S', amount: 10000, isAdmin: true })
      .expect(400);
    expect(errorOf(res).code).toBe('VALIDATION_FAILED');
    const fields = errorOf(res).details.map((d) => d.field ?? d.code);
    expect(fields).toEqual(expect.arrayContaining(['name', 'amount', 'unrecognized_keys']));
  });

  it('validates and coerces query parameters', async () => {
    await http().get('/api/v1/__test/list?limit=10').expect(200, { limit: 10 });
    const res = await http().get('/api/v1/__test/list?limit=500').expect(400);
    expect(errorOf(res).details[0]).toMatchObject({ field: 'limit', code: 'too_big' });
  });
});

describe('rate limiting', () => {
  it('allows the policy limit, then 429 with Retry-After', async () => {
    await http().get('/api/v1/__test/limited').expect(200);
    await http().get('/api/v1/__test/limited').expect(200);
    const res = await http().get('/api/v1/__test/limited').expect(429);
    expect(errorOf(res).code).toBe('RATE_LIMITED');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });
});
