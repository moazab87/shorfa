import { RequestMethod } from '@nestjs/common';
import { type NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { Logger } from 'nestjs-pino';
import { AppConfig } from './config/app-config.js';
import { createOpenApiDocument } from './openapi/openapi.js';

/** Global HTTP setup shared by the server entrypoint, the OpenAPI generator and the HTTP tests. */
export function configureHttpApp<T extends NestExpressApplication>(app: T): T {
  const config = app.get(AppConfig);

  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: 'health/live', method: RequestMethod.GET },
      { path: 'health/ready', method: RequestMethod.GET },
    ],
  });
  // Number of reverse-proxy hops in front of the API, so `req.ip` is the real client (rate limits).
  app.set('trust proxy', config.get('TRUST_PROXY_HOPS'));
  app.use(cookieParser());
  app.enableShutdownHooks();

  if (config.openApiUiEnabled) {
    SwaggerModule.setup('api/docs', app, () => createOpenApiDocument(app));
  }
  return app;
}
