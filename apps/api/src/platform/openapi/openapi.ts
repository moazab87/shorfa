import { type INestApplication } from '@nestjs/common';
import { DocumentBuilder, type OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import '../errors/error-envelope.js';
import { componentRef, namedComponentSchemas } from './schema-ref.js';

/**
 * Builds the OpenAPI document from controllers and their Zod schemas (ADR-0010).
 * The generated file (`apps/api/openapi.json`) is committed and feeds `@shorfa/api-client`.
 */
export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Shorfa API')
    .setDescription(
      'Real estate marketplace and property management API. Errors use the `ErrorEnvelope` schema; ' +
        'messages follow `Accept-Language` (ar | en).',
    )
    .setVersion('1.0.0')
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    // `SystemController.live` → `systemLive`: stable, readable names in the generated client.
    operationIdFactory: (controllerKey, methodKey) =>
      `${controllerKey.replace(/Controller$/, '').replace(/^./, (c) => c.toLowerCase())}${methodKey.replace(/^./, (c) => c.toUpperCase())}`,
  });
  document.components ??= {};
  document.components.schemas = { ...document.components.schemas, ...namedComponentSchemas() };

  // Every operation can fail with the error envelope; declaring it lets clients type their errors.
  for (const pathItem of Object.values(document.paths)) {
    for (const operation of Object.values(pathItem as Record<string, { responses?: object }>)) {
      if (operation && typeof operation === 'object' && 'responses' in operation) {
        operation.responses = {
          ...operation.responses,
          default: {
            description: 'Error (see ErrorEnvelope)',
            content: { 'application/json': { schema: { $ref: componentRef('ErrorEnvelope') } } },
          },
        };
      }
    }
  }
  return document;
}
