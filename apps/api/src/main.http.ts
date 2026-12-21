import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { AppConfig } from './platform/config/app-config.js';
import { configureHttpApp } from './platform/http-app.js';

async function bootstrap(): Promise<void> {
  const app = configureHttpApp(
    await NestFactory.create<NestExpressApplication>(AppModule.forRoot(), { bufferLogs: true }),
  );
  const port = app.get(AppConfig).get('API_PORT');
  await app.listen(port);
  app.get(Logger).log(`API listening on port ${port}`, 'Bootstrap');
}

await bootstrap();
