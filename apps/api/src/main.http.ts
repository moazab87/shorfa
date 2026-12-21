import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureHttpApp } from './platform/http-app.js';

async function bootstrap(): Promise<void> {
  const app = configureHttpApp(await NestFactory.create(AppModule));
  // Typed, validated configuration arrives in slice F2; until then only the port is read.
  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port);
  Logger.log(`API listening on port ${port}`, 'Bootstrap');
}

void bootstrap();
