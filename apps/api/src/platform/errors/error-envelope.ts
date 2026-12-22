import { z } from 'zod';

/** Wire shape of every error response (architecture §7.1). Also published in OpenAPI. */
export const errorEnvelopeSchema = z
  .object({
    error: z.object({
      code: z.string().describe('Stable machine-readable error code'),
      message: z.string().describe('Translated, user-facing message (Accept-Language: ar | en)'),
      details: z
        .array(
          z.object({
            field: z.string().optional(),
            code: z.string(),
            message: z.string().optional(),
          }),
        )
        .describe('Per-field problems; empty when not applicable'),
      requestId: z
        .string()
        .describe('Correlates with server logs; quote it when reporting a problem'),
    }),
  })
  .meta({ id: 'ErrorEnvelope' });

export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
