import { z } from 'zod';

/** OpenAPI path for a named component schema. */
export const componentRef = (id: string): string => `#/components/schemas/${id}`;

/**
 * `$ref` to a Zod schema registered with `.meta({ id })`, for `@ApiResponse({ schema })`.
 * Throws at start-up if the schema has no id, so an undocumented schema is caught immediately.
 */
export function schemaRef(schema: z.ZodType): { $ref: string } {
  const id = z.globalRegistry.get(schema)?.id;
  if (!id) throw new Error('schemaRef() needs a schema registered with .meta({ id })');
  return { $ref: componentRef(id) };
}

/** Every named Zod schema as OpenAPI 3.0 components, with refs between them resolved to components. */
export function namedComponentSchemas(): Record<string, object> {
  const { schemas } = z.toJSONSchema(z.globalRegistry, {
    target: 'openapi-3.0',
    uri: componentRef,
  });
  return Object.fromEntries(
    Object.entries(schemas).map(([id, schema]) => {
      // `$id` / `$schema` are JSON Schema document keywords, not valid inside OpenAPI components.
      const { $id, $schema, ...rest } = schema as Record<string, unknown>;
      return [id, rest];
    }),
  );
}
