import { z } from 'zod';
import { AppException } from '../errors/app.exception.js';
import { ErrorCode } from '../errors/error-codes.js';

export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 25;

/** Query parameters for every cursor-paginated list (architecture §7.1). */
export const cursorPageQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  cursor: z.string().min(1).max(512).optional(),
});
export type CursorPageQuery = z.infer<typeof cursorPageQuerySchema>;

export interface CursorPage<T> {
  data: T[];
  page: { nextCursor: string | null; limit: number };
}

/** Wraps an item schema in the standard page envelope, for OpenAPI response schemas. */
export function cursorPageSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    page: z.object({ nextCursor: z.string().nullable(), limit: z.number().int() }),
  });
}

/** Cursors are opaque to clients: base64url-encoded JSON of the last item's sort key. */
export function encodeCursor(position: unknown): string {
  return Buffer.from(JSON.stringify(position), 'utf8').toString('base64url');
}

/** Decodes and validates a cursor; a tampered or malformed cursor is a 400, never a 500. */
export function decodeCursor<T extends z.ZodType>(cursor: string, schema: T): z.infer<T> {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    return schema.parse(parsed);
  } catch {
    throw new AppException(ErrorCode.VALIDATION_FAILED, 400, [
      { field: 'cursor', code: 'invalid_cursor' },
    ]);
  }
}

/**
 * Builds a page from `limit + 1` fetched rows: the extra row only signals that another page
 * exists, and the cursor points at the last returned row.
 */
export function toCursorPage<T>(
  rows: T[],
  limit: number,
  positionOf: (row: T) => unknown,
): CursorPage<T> {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  const last = data.at(-1);
  return {
    data,
    page: {
      nextCursor: hasMore && last !== undefined ? encodeCursor(positionOf(last)) : null,
      limit,
    },
  };
}
