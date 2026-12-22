import { randomUUID } from 'node:crypto';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { type StartedRedisContainer } from '@testcontainers/redis';
import pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { errorEnvelopeSchema } from '../src/platform/errors/error-envelope.js';
import { IdempotencyStore } from '../src/platform/idempotency/idempotency.store.js';
import { startPostgres, type TestDatabase } from './support/postgres-container.js';
import { probeCounters } from './support/probe.controller.js';
import { startRedis } from './support/redis-container.js';
import { createTestApp } from './support/test-app.js';

let db: TestDatabase;
let redis: StartedRedisContainer;
let app: NestExpressApplication;

const errorOf = (res: request.Response) => errorEnvelopeSchema.parse(res.body).error;
const pay = (key: string | null, body: object, scope = 'ws:a') => {
  const req = request(app.getHttpServer()).post('/api/v1/__test/pay').set('x-test-scope', scope);
  return (key === null ? req : req.set('Idempotency-Key', key)).send(body);
};

beforeAll(async () => {
  [db, redis] = await Promise.all([startPostgres(), startRedis()]);
  app = await createTestApp({ redisUrl: redis.getConnectionUrl(), databaseUrl: db.appUrl });
});

afterAll(async () => {
  await app?.close();
  await Promise.all([redis?.stop(), db?.stop()]);
});

beforeEach(() => {
  probeCounters.pay = 0;
});

describe('Idempotency-Key', () => {
  it('is required on routes marked required', async () => {
    const res = await pay(null, { amount: '10.00' }).expect(400);
    expect(errorOf(res).code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    expect(probeCounters.pay).toBe(0);
  });

  it('rejects a malformed key', async () => {
    const res = await pay('has space', { amount: '10.00' }).expect(400);
    expect(errorOf(res)).toMatchObject({
      code: 'VALIDATION_FAILED',
      details: [{ field: 'header.idempotency-key', code: 'invalid_format' }],
    });
  });

  it('replays the stored response without running the handler again', async () => {
    const key = randomUUID();
    const first = await pay(key, { amount: '10.00' }).expect(201);
    const again = await pay(key, { amount: '10.00' }).expect(201);
    expect(first.body).toEqual({ n: 1, amount: '10.00', at: '1970-01-01T00:00:00.000Z' });
    expect(again.body).toEqual(first.body);
    expect(again.headers['idempotent-replayed']).toBe('true');
    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(probeCounters.pay).toBe(1);
  });

  it('treats key order in the body as the same request', async () => {
    const key = randomUUID();
    await request(app.getHttpServer())
      .post('/api/v1/__test/pay')
      .set({ 'x-test-scope': 'ws:a', 'Idempotency-Key': key, 'Content-Type': 'application/json' })
      .send('{"amount":"1.00","fail":false}')
      .expect(201);
    await request(app.getHttpServer())
      .post('/api/v1/__test/pay')
      .set({ 'x-test-scope': 'ws:a', 'Idempotency-Key': key, 'Content-Type': 'application/json' })
      .send('{"fail":false,"amount":"1.00"}')
      .expect(201);
    expect(probeCounters.pay).toBe(1);
  });

  it('returns 422 IDEMPOTENCY_KEY_REUSED for a different request with the same key', async () => {
    const key = randomUUID();
    await pay(key, { amount: '10.00' }).expect(201);
    const res = await pay(key, { amount: '99.00' }).expect(422);
    expect(errorOf(res).code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(probeCounters.pay).toBe(1);
  });

  it('keeps keys of different scopes apart', async () => {
    const key = randomUUID();
    await pay(key, { amount: '10.00' }, 'ws:a').expect(201);
    const other = await pay(key, { amount: '10.00' }, 'ws:b').expect(201);
    expect(other.headers['idempotent-replayed']).toBeUndefined();
    expect(probeCounters.pay).toBe(2);
  });

  it('runs concurrent duplicates once; the others get 409 or the replay', async () => {
    const key = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 8 }, () => pay(key, { amount: '5.00' })),
    );
    const statuses = results.map((r) => r.status);
    expect(probeCounters.pay).toBe(1);
    expect(statuses.filter((s) => s === 201).length).toBeGreaterThanOrEqual(1);
    for (const res of results.filter((r) => r.status === 409)) {
      expect(errorOf(res).code).toBe('IDEMPOTENCY_REQUEST_IN_PROGRESS');
      expect(res.headers['retry-after']).toBe('1');
    }
    expect(statuses.every((s) => s === 201 || s === 409)).toBe(true);
  });

  it('releases the key when the request fails, so a retry runs', async () => {
    const key = randomUUID();
    await pay(key, { amount: '1.00', fail: true }).expect(409);
    await pay(key, { amount: '1.00', fail: true }).expect(409);
    expect(probeCounters.pay).toBe(2);
  });

  it('releases the key when validation fails', async () => {
    const key = randomUUID();
    await pay(key, { amount: 1 }).expect(400);
    await pay(key, { amount: '1.00' }).expect(201);
  });

  it('works without a key on routes where it is optional', async () => {
    const note = () =>
      request(app.getHttpServer()).post('/api/v1/__test/note').set('x-test-scope', 'ws:a');
    await note().expect(200);
    await note().expect(200);
    expect(probeCounters.pay).toBe(2);
  });

  it('ignores an expired record (24 h)', async () => {
    const key = randomUUID();
    await pay(key, { amount: '10.00' }).expect(201);
    const client = new pg.Client({ connectionString: db.systemUrl });
    await client.connect();
    await client.query(
      `UPDATE idempotency_records SET expires_at = now() - interval '1 second' WHERE idempotency_key = $1`,
      [key],
    );
    await client.end();
    const res = await pay(key, { amount: '99.00' }).expect(201);
    expect(res.body).toMatchObject({ n: 2, amount: '99.00' });
  });

  it('store: TTL is 24 hours', async () => {
    const store = app.get(IdempotencyStore);
    const now = new Date('2026-12-22T10:00:00Z');
    const key = randomUUID();
    await store.claim(
      { scopeKey: 's', idempotencyKey: key, route: 'r', requestHash: 'h'.repeat(64) },
      now,
    );
    const client = new pg.Client({ connectionString: db.systemUrl });
    await client.connect();
    const { rows } = await client.query<{ expires_at: Date }>(
      'SELECT expires_at FROM idempotency_records WHERE idempotency_key = $1',
      [key],
    );
    await client.end();
    expect(rows[0]!.expires_at.toISOString()).toBe('2026-12-23T10:00:00.000Z');
  });
});
