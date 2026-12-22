import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { AppModule } from '../app.module.js';
import { configureHttpApp } from '../platform/http-app.js';
import { createOpenApiDocument } from '../platform/openapi/openapi.js';

/**
 * Writes `apps/api/openapi.json` without starting the server or connecting to Redis/S3
 * (connections open on module init, which this script never triggers).
 */
async function main(): Promise<void> {
  const app = configureHttpApp(
    await NestFactory.create<NestExpressApplication>(AppModule.forRoot(), {
      logger: false,
      abortOnError: false,
    }),
  );
  const document = createOpenApiDocument(app);
  const target = resolve(import.meta.dirname, '../../openapi.json');
  await writeFile(target, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  await app.close();
}

await main();
