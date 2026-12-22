import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { DatabaseService } from '../database/database.service.js';

/** How long a key protects a request (architecture §6.2). */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

export interface ClaimInput {
  scopeKey: string;
  idempotencyKey: string;
  route: string;
  requestHash: string;
}

export type Claim =
  | { kind: 'proceed' }
  | { kind: 'replay'; status: number; body: unknown }
  | { kind: 'mismatch' }
  | { kind: 'in_progress' };

/** idempotency_records access. The table is platform-level (no RLS): rows are keyed by scope. */
@Injectable()
export class IdempotencyStore {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Atomically claims the key (INSERT … ON CONFLICT DO NOTHING) or reports what holds it.
   * Expired records are deleted and the claim retried.
   */
  async claim(input: ClaimInput, now = new Date()): Promise<Claim> {
    const records = this.db.client.idempotencyRecord;
    for (let attempt = 0; attempt < 3; attempt++) {
      const { count } = await records.createMany({
        data: {
          ...input,
          status: 'IN_PROGRESS',
          expiresAt: new Date(now.getTime() + IDEMPOTENCY_TTL_MS),
        },
        skipDuplicates: true,
      });
      if (count === 1) return { kind: 'proceed' };

      const id = { scopeKey: input.scopeKey, idempotencyKey: input.idempotencyKey };
      const existing = await records.findUnique({ where: { scopeKey_idempotencyKey: id } });
      if (!existing) continue; // released between our insert and read
      if (existing.expiresAt <= now) {
        await records.deleteMany({ where: { ...id, expiresAt: { lte: now } } });
        continue;
      }
      if (existing.requestHash !== input.requestHash) return { kind: 'mismatch' };
      if (existing.status === 'IN_PROGRESS') return { kind: 'in_progress' };
      return {
        kind: 'replay',
        status: existing.responseStatus ?? 200,
        body: existing.responseBody,
      };
    }
    return { kind: 'in_progress' };
  }

  async complete(scopeKey: string, idempotencyKey: string, status: number, body: unknown) {
    // Stored exactly as it was serialized to the client (Dates and Decimals become strings).
    const json: unknown = body === undefined ? null : JSON.parse(JSON.stringify(body));
    await this.db.client.idempotencyRecord.update({
      where: { scopeKey_idempotencyKey: { scopeKey, idempotencyKey } },
      data: {
        status: 'DONE',
        responseStatus: status,
        responseBody: json === null ? Prisma.JsonNull : (json as Prisma.InputJsonValue),
      },
    });
  }

  /** Frees the key after a failed request, so the client can retry with the same key. */
  async release(scopeKey: string, idempotencyKey: string): Promise<void> {
    await this.db.client.idempotencyRecord.deleteMany({
      where: { scopeKey, idempotencyKey, status: 'IN_PROGRESS' },
    });
  }
}
