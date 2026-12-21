import { type INestApplication, RequestMethod } from '@nestjs/common';

/** Global HTTP setup shared by the server entrypoint and the HTTP tests. */
export function configureHttpApp<T extends INestApplication>(app: T): T {
  app.setGlobalPrefix('api/v1', {
    exclude: [{ path: 'health/live', method: RequestMethod.GET }],
  });
  app.enableShutdownHooks();
  return app;
}
