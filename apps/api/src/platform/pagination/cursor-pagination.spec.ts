import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppException } from '../errors/app.exception.js';
import {
  cursorPageQuerySchema,
  decodeCursor,
  encodeCursor,
  toCursorPage,
} from './cursor-pagination.js';

const position = z.strictObject({ createdAt: z.string(), id: z.string() });

describe('cursor pagination', () => {
  it('round-trips a cursor', () => {
    const value = { createdAt: '2027-01-01T00:00:00.000Z', id: 'abc' };
    expect(decodeCursor(encodeCursor(value), position)).toEqual(value);
  });

  it.each(['not-base64-json', encodeCursor({ id: 1 }), encodeCursor('x')])(
    'rejects a malformed or tampered cursor as a 400 (%s)',
    (cursor) => {
      expect(() => decodeCursor(cursor, position)).toThrow(AppException);
      try {
        decodeCursor(cursor, position);
      } catch (e) {
        expect((e as AppException).getStatus()).toBe(400);
        expect((e as AppException).details).toEqual([{ field: 'cursor', code: 'invalid_cursor' }]);
      }
    },
  );

  it('signals a next page only when an extra row was fetched', () => {
    const rows = [1, 2, 3].map((n) => ({ id: `id${n}` }));
    const page = toCursorPage(rows, 2, (r) => ({ id: r.id }));
    expect(page.data).toHaveLength(2);
    expect(page.page.nextCursor).toBe(encodeCursor({ id: 'id2' }));

    const last = toCursorPage(rows.slice(0, 2), 2, (r) => ({ id: r.id }));
    expect(last.page.nextCursor).toBeNull();
  });

  it('defaults limit to 25, caps it at 100 and rejects unknown query keys', () => {
    expect(cursorPageQuerySchema.parse({})).toEqual({ limit: 25 });
    expect(cursorPageQuerySchema.parse({ limit: '100' }).limit).toBe(100);
    expect(cursorPageQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(cursorPageQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(cursorPageQuerySchema.safeParse({ page: '2' }).success).toBe(false);
  });
});
