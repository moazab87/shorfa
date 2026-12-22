import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { type OpenAPIObject } from '@nestjs/swagger';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureHttpApp } from '../src/platform/http-app.js';
import { createOpenApiDocument } from '../src/platform/openapi/openapi.js';

function collectRefs(node: unknown, refs: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((item) => collectRefs(item, refs));
  else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (key === '$ref' && typeof value === 'string') refs.push(value);
      else collectRefs(value, refs);
    }
  }
  return refs;
}

let app: NestExpressApplication;
let document: OpenAPIObject;

beforeAll(async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    OPENAPI_UI_ENABLED: 'false',
    REDIS_URL: 'redis://127.0.0.1:9',
    DATABASE_URL: 'postgresql://app_user:unused@127.0.0.1:9/shorfa',
    S3_ENDPOINT: 'http://127.0.0.1:9',
    S3_ACCESS_KEY_ID: 'test',
    S3_SECRET_ACCESS_KEY: 'test-secret',
  });
  // Same path as the generator: no init, so no connection to Redis or S3 is attempted.
  app = configureHttpApp(
    await NestFactory.create<NestExpressApplication>(AppModule.forRoot(), { logger: false }),
  );
  document = createOpenApiDocument(app);
});

afterAll(async () => {
  await app?.close();
});

describe('OpenAPI document', () => {
  it('resolves every $ref to a component schema', () => {
    const refs = collectRefs(document);
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(ref).toMatch(/^#\/components\/schemas\//);
      const name = ref.split('/').at(-1) ?? '';
      expect(document.components?.schemas, ref).toHaveProperty(name);
    }
  });

  it('publishes the error envelope and the health routes outside /api/v1', () => {
    expect(document.components?.schemas).toHaveProperty('ErrorEnvelope');
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining(['/health/live', '/health/ready']),
    );
  });

  it('contains no JSON-Schema-only keywords OpenAPI 3.0 rejects', () => {
    const text = JSON.stringify(document);
    expect(text).not.toContain('"$schema"');
    expect(text).not.toContain('#/definitions/');
  });
});

describe('OpenAPI operations', () => {
  it('names operations readably and declares the error envelope as the default response', () => {
    const live = document.paths['/health/live']?.get;
    expect(live?.operationId).toBe('systemLive');
    expect(live?.responses.default).toMatchObject({
      content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorEnvelope' } } },
    });
  });
});
