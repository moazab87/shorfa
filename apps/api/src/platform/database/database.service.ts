import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { type PrismaClient } from '../../generated/prisma/client.js';
import { AppConfig } from '../config/app-config.js';
import { createPrisma, type PrismaHandle } from './prisma-factory.js';
import {
  forWorkspace,
  inWorkspace,
  type WorkspaceTx,
  type WorkspaceTxOptions,
} from './workspace-scope.js';

/**
 * The API's database access, connected as app_user (RLS enforced). Workspace data must go
 * through `inWorkspace` / `forWorkspace`; `client` is for platform tables without RLS.
 */
@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly logger = new Logger('Database');
  private readonly handle: PrismaHandle;

  constructor(config: AppConfig) {
    this.handle = createPrisma({
      url: config.get('DATABASE_URL'),
      poolMax: config.get('DATABASE_POOL_MAX'),
      statementTimeoutMs: config.get('DATABASE_STATEMENT_TIMEOUT_MS'),
      applicationName: 'shorfa-api',
      onPoolError: (err) => this.logger.error({ err }, 'Idle database connection failed'),
    });
  }

  get client(): PrismaClient {
    return this.handle.client;
  }

  inWorkspace<T>(
    workspaceId: string,
    fn: (tx: WorkspaceTx) => Promise<T>,
    options?: WorkspaceTxOptions,
  ): Promise<T> {
    return inWorkspace(this.handle.client, workspaceId, fn, options);
  }

  forWorkspace(workspaceId: string) {
    return forWorkspace(this.handle.client, workspaceId);
  }

  async ping(): Promise<void> {
    await this.handle.client.$queryRaw`SELECT 1`;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.handle.close();
  }
}
