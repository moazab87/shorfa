import { createHmac } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { type Request } from 'express';
import { type Prisma } from '../../generated/prisma/client.js';
import { AppConfig } from '../config/app-config.js';
import { DatabaseService } from '../database/database.service.js';

/** Action names from the audit catalogue (architecture §6.3). */
export type AuditAction =
  | 'auth.signed_up'
  | 'auth.email_verified'
  | 'auth.login_succeeded'
  | 'auth.login_failed'
  | 'auth.login_locked'
  | 'auth.password_reset_requested'
  | 'auth.password_changed'
  | 'auth.sessions_revoked'
  | 'user.profile_updated'
  | 'user.email_change_requested';

export interface AuditInput {
  action: AuditAction;
  actorUserId?: string | null;
  workspaceId?: string | null;
  entityType?: string;
  entityId?: string;
  /** Field names and non-sensitive values only: never passwords, tokens or raw contact data. */
  changes?: Prisma.InputJsonValue;
  req?: Request;
}

type Db = Pick<Prisma.TransactionClient, 'auditEvent'>;

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');

  constructor(
    private readonly db: DatabaseService,
    private readonly config: AppConfig,
  ) {}

  /** HMAC, so audit rows can correlate events from one address without storing it. */
  private hash(value: string | undefined): string | undefined {
    if (!value) return undefined;
    return createHmac('sha256', this.config.get('AUDIT_HASH_SECRET')).update(value).digest('hex');
  }

  /** Writes the event. Pass `tx` to commit it atomically with the change it records. */
  async record(input: AuditInput, tx?: Db): Promise<void> {
    const { req } = input;
    await (tx ?? this.db.client).auditEvent.create({
      data: {
        action: input.action,
        actorUserId: input.actorUserId ?? null,
        actorKind: input.actorUserId ? 'USER' : 'ANONYMOUS',
        workspaceId: input.workspaceId ?? null,
        entityType: input.entityType,
        entityId: input.entityId,
        changes: input.changes,
        requestId: typeof req?.id === 'string' ? req.id : undefined,
        ipHash: this.hash(req?.ip),
        userAgentHash: this.hash(req?.header('user-agent')),
      },
    });
  }

  /** For security events on paths that must not fail because auditing failed (e.g. sign-in). */
  async recordSafely(input: AuditInput): Promise<void> {
    await this.record(input).catch((err: unknown) =>
      this.logger.error({ err, action: input.action }, 'Audit write failed'),
    );
  }
}
