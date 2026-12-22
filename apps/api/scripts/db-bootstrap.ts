/**
 * One-time, idempotent database bootstrap. Runs with the PostgreSQL superuser
 * (DATABASE_ADMIN_URL), never at application runtime.
 *
 * - Creates or updates the three login roles from MIGRATION_DATABASE_URL, DATABASE_URL and
 *   DATABASE_SYSTEM_URL (role names are fixed; passwords come from the URLs).
 * - Installs the extensions in template1, so shadow databases created by `prisma migrate dev`
 *   have them too (postgis cannot be created by a non-superuser).
 * - Creates the application database owned by app_migrator and limits CONNECT to the app roles.
 *
 * Usage: node scripts/db-bootstrap.ts   (reads ../../.env outside production)
 */
import pg from 'pg';

const EXTENSIONS = ['citext', 'pg_trgm', 'btree_gist', 'postgis'] as const;

interface RoleSpec {
  envVar: string;
  name: 'app_migrator' | 'app_user' | 'app_system';
  attributes: string;
}

function loadEnv(): void {
  if (process.env.NODE_ENV === 'production') return;
  for (const file of ['.env', '../../.env']) {
    try {
      process.loadEnvFile(file);
    } catch {
      // Optional file.
    }
  }
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

async function withClient<T>(url: string, fn: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

async function main(): Promise<void> {
  loadEnv();
  const production = process.env.NODE_ENV === 'production';
  const adminUrl = required('DATABASE_ADMIN_URL');

  const roles: RoleSpec[] = [
    {
      envVar: 'MIGRATION_DATABASE_URL',
      name: 'app_migrator',
      // CREATEDB only outside production: `prisma migrate dev` needs a shadow database.
      attributes: `LOGIN NOSUPERUSER NOCREATEROLE NOBYPASSRLS ${production ? 'NOCREATEDB' : 'CREATEDB'}`,
    },
    {
      envVar: 'DATABASE_URL',
      name: 'app_user',
      attributes: 'LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB NOBYPASSRLS',
    },
    {
      envVar: 'DATABASE_SYSTEM_URL',
      name: 'app_system',
      attributes: 'LOGIN NOSUPERUSER NOCREATEROLE NOCREATEDB BYPASSRLS',
    },
  ];

  const parsed = roles.map((role) => {
    const url = new URL(required(role.envVar));
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    const database = decodeURIComponent(url.pathname.slice(1));
    if (user !== role.name) throw new Error(`${role.envVar} must use the role ${role.name}`);
    if (password.length < 12) throw new Error(`${role.envVar}: password must be ≥ 12 characters`);
    if (!/^[a-z][a-z0-9_]{0,62}$/.test(database)) {
      throw new Error(`${role.envVar}: invalid database name`);
    }
    return { ...role, password, database };
  });
  const database = parsed[0]!.database;
  if (parsed.some((role) => role.database !== database)) {
    throw new Error('All database URLs must point to the same database');
  }
  const db = quoteIdent(database);

  // Extensions first, so a new database (and every shadow database) inherits them.
  await installExtensions(adminUrl, 'template1');

  await withClient(adminUrl, async (admin) => {
    for (const role of parsed) {
      const exists = await admin.query('SELECT 1 FROM pg_roles WHERE rolname = $1', [role.name]);
      const verb = exists.rowCount ? 'ALTER' : 'CREATE';
      await admin.query(
        `${verb} ROLE ${role.name} ${role.attributes} PASSWORD ${admin.escapeLiteral(role.password)}`,
      );
      console.log(`role ${role.name}: ${verb === 'CREATE' ? 'created' : 'updated'}`);
    }

    const dbExists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if (!dbExists.rowCount) {
      await admin.query(
        `CREATE DATABASE ${db} OWNER app_migrator TEMPLATE template1 ENCODING 'UTF8'`,
      );
      console.log(`database ${database}: created`);
    } else {
      await admin.query(`ALTER DATABASE ${db} OWNER TO app_migrator`);
      console.log(`database ${database}: exists`);
    }
    await admin.query(`REVOKE ALL ON DATABASE ${db} FROM PUBLIC`);
    await admin.query(`GRANT CONNECT, TEMPORARY ON DATABASE ${db} TO app_user, app_system`);
    await admin.query(`GRANT ALL ON DATABASE ${db} TO app_migrator`);
    await admin.query(`ALTER DATABASE ${db} SET timezone TO 'UTC'`);
  });

  await installExtensions(adminUrl, database);
  console.log(`extensions: ${EXTENSIONS.join(', ')}`);
}

async function installExtensions(adminUrl: string, database: string): Promise<void> {
  const url = new URL(adminUrl);
  url.pathname = `/${database}`;
  await withClient(url.toString(), async (client) => {
    for (const extension of EXTENSIONS) {
      await client.query(`CREATE EXTENSION IF NOT EXISTS ${extension}`);
    }
  });
}

main().catch((err: unknown) => {
  console.error(`db:bootstrap failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
