import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../../generated/prisma/client.js';

export interface DatabaseOptions {
  url: string;
  poolMax: number;
  statementTimeoutMs: number;
  applicationName: string;
  onPoolError?: (err: Error) => void;
}

export interface PrismaHandle {
  client: PrismaClient;
  pool: pg.Pool;
  close(): Promise<void>;
}

/**
 * Prisma 7 with the node-postgres driver adapter over a pool we own (so we can size it, set a
 * statement timeout, and close it). Connections are opened lazily on first query.
 */
export function createPrisma(options: DatabaseOptions): PrismaHandle {
  const pool = new pg.Pool({
    connectionString: options.url,
    max: options.poolMax,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 300_000,
    statement_timeout: options.statementTimeoutMs,
    application_name: options.applicationName,
  });
  // An idle client that loses its connection emits on the pool; unhandled, it would crash the process.
  pool.on('error', (err) => options.onPoolError?.(err));
  const client = new PrismaClient({ adapter: new PrismaPg(pool) });
  return {
    client,
    pool,
    async close() {
      await client.$disconnect();
      await pool.end();
    },
  };
}
