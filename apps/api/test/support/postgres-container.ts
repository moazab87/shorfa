import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';

const API_DIR = fileURLToPath(new URL('../..', import.meta.url));

export interface TestDatabase {
  container: StartedPostgreSqlContainer;
  adminUrl: string;
  migratorUrl: string;
  /** app_user: what the HTTP API connects as (RLS enforced). */
  appUrl: string;
  /** app_system: BYPASSRLS, worker only. */
  systemUrl: string;
  stop(): Promise<void>;
}

/**
 * Same image as compose.yaml, prepared exactly like a real environment: `db:bootstrap`
 * (superuser) then `prisma migrate deploy` (app_migrator).
 */
export async function startPostgres(): Promise<TestDatabase> {
  const container = await new PostgreSqlContainer('postgis/postgis:18-3.7').start();
  const base = `postgresql://%s@${container.getHost()}:${container.getPort()}`;
  const url = (credentials: string, db: string) => `${base.replace('%s', credentials)}/${db}`;
  const db: Omit<TestDatabase, 'stop'> = {
    container,
    adminUrl: container.getConnectionUri(),
    migratorUrl: url('app_migrator:migrator-test-password', 'shorfa'),
    appUrl: url('app_user:app-user-test-password', 'shorfa'),
    systemUrl: url('app_system:app-system-test-password', 'shorfa'),
  };
  const env = {
    PATH: process.env.PATH,
    NODE_ENV: 'test',
    DATABASE_ADMIN_URL: db.adminUrl,
    MIGRATION_DATABASE_URL: db.migratorUrl,
    DATABASE_URL: db.appUrl,
    DATABASE_SYSTEM_URL: db.systemUrl,
    PRISMA_HIDE_UPDATE_MESSAGE: '1',
  };
  const run = (file: string, args: string[]) =>
    execFileSync(file, args, { cwd: API_DIR, env, stdio: 'pipe' });
  run(process.execPath, ['scripts/db-bootstrap.ts']);
  run('node_modules/.bin/prisma', ['migrate', 'deploy']);
  return { ...db, stop: async () => void (await container.stop()) };
}
