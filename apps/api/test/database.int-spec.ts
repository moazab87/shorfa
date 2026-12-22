import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrisma, type PrismaHandle } from '../src/platform/database/prisma-factory.js';
import { forWorkspace, inWorkspace } from '../src/platform/database/workspace-scope.js';
import { normalizeArEn } from '../src/platform/text/normalize-ar-en.js';
import { startPostgres, type TestDatabase } from './support/postgres-container.js';

let db: TestDatabase;
let app: PrismaHandle; // app_user, pool of 1: every query reuses the same connection
let system: PrismaHandle; // app_system (BYPASSRLS)

const A = randomUUID();
const B = randomUUID();

async function sql<T extends pg.QueryResultRow>(url: string, text: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end();
  }
}

const handle = (url: string) =>
  createPrisma({ url, poolMax: 1, statementTimeoutMs: 5_000, applicationName: 'test' });

beforeAll(async () => {
  db = await startPostgres();
  // A workspace-owned table created the way later migrations will: as app_migrator, with the helper.
  await sql(
    db.migratorUrl,
    `CREATE TABLE rls_probe (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       workspace_id uuid NOT NULL,
       label text NOT NULL
     );
     SELECT app_enable_workspace_rls('rls_probe');`,
  );
  // FORCE ROW LEVEL SECURITY binds even the owner; seed data goes in as app_system.
  await sql(
    db.systemUrl,
    `INSERT INTO rls_probe (workspace_id, label) VALUES ('${A}', 'a1'), ('${A}', 'a2'), ('${B}', 'b1')`,
  );
  app = handle(db.appUrl);
  system = handle(db.systemUrl);
});

afterAll(async () => {
  await app?.close();
  await system?.close();
  await db?.stop();
});

const labels = (rows: { label: string }[]) => rows.map((r) => r.label).sort();

describe('roles and privileges', () => {
  it('creates the three roles with the intended attributes', async () => {
    const rows = await sql<{ rolname: string; rolbypassrls: boolean; rolsuper: boolean }>(
      db.adminUrl,
      `SELECT rolname, rolbypassrls, rolsuper FROM pg_roles WHERE rolname LIKE 'app_%' ORDER BY 1`,
    );
    expect(rows).toEqual([
      { rolname: 'app_migrator', rolbypassrls: false, rolsuper: false },
      { rolname: 'app_system', rolbypassrls: true, rolsuper: false },
      { rolname: 'app_user', rolbypassrls: false, rolsuper: false },
    ]);
  });

  it('installs the required extensions', async () => {
    const rows = await sql<{ extname: string }>(db.appUrl, 'SELECT extname FROM pg_extension');
    expect(rows.map((r) => r.extname)).toEqual(
      expect.arrayContaining(['citext', 'pg_trgm', 'btree_gist', 'postgis']),
    );
  });

  it('binds the table owner too (FORCE ROW LEVEL SECURITY)', async () => {
    expect(await sql(db.migratorUrl, 'SELECT * FROM rls_probe')).toEqual([]);
  });

  it('app_user cannot run DDL or read the migration history', async () => {
    await expect(sql(db.appUrl, 'CREATE TABLE x (id int)')).rejects.toThrow(/permission denied/);
    await expect(sql(db.appUrl, 'DROP TABLE rls_probe')).rejects.toThrow(/must be owner/);
    await expect(sql(db.appUrl, 'SELECT * FROM _prisma_migrations')).rejects.toThrow(
      /permission denied/,
    );
  });

  it('the baseline migration refuses to run as any role but app_migrator', async () => {
    const dir = new URL('../prisma/migrations/', import.meta.url);
    const baseline = readdirSync(dir).find((name) => name.endsWith('_platform_baseline'))!;
    const migration = readFileSync(new URL(`${baseline}/migration.sql`, dir), 'utf8');
    const adminOnAppDb = db.adminUrl.replace(/\/[^/]+$/, '/shorfa');
    await expect(sql(adminOnAppDb, migration)).rejects.toThrow(
      /migrations must run as app_migrator, not test/,
    );
  });
});

describe('row-level security', () => {
  it('fails closed: no workspace set → no rows, and inserts are rejected', async () => {
    const rows = await app.client.$queryRaw<{ label: string }[]>`SELECT label FROM rls_probe`;
    expect(rows).toEqual([]);
    await expect(
      app.client.$executeRaw`INSERT INTO rls_probe (workspace_id, label) VALUES (${A}::uuid, 'x')`,
    ).rejects.toThrow(/row-level security/);
  });

  it('inWorkspace sees only that workspace', async () => {
    const rows = await inWorkspace(
      app.client,
      A,
      (tx) => tx.$queryRaw<{ label: string }[]>`SELECT label FROM rls_probe`,
    );
    expect(labels(rows)).toEqual(['a1', 'a2']);
  });

  it('WITH CHECK blocks writing or moving rows into another workspace', async () => {
    await expect(
      inWorkspace(
        app.client,
        A,
        (tx) =>
          tx.$executeRaw`INSERT INTO rls_probe (workspace_id, label) VALUES (${B}::uuid, 'x')`,
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      inWorkspace(
        app.client,
        A,
        (tx) => tx.$executeRaw`UPDATE rls_probe SET workspace_id = ${B}::uuid WHERE label = 'a1'`,
      ),
    ).rejects.toThrow(/row-level security/);
    const updated = await inWorkspace(
      app.client,
      A,
      (tx) => tx.$executeRaw`UPDATE rls_probe SET label = label WHERE label = 'b1'`,
    );
    expect(updated).toBe(0); // B's row is invisible, so it cannot be updated either
  });

  it('does not leak the setting to the next use of a pooled connection', async () => {
    const pid = () =>
      app.client.$queryRaw<{ pid: number; ws: string | null }[]>`
        SELECT pg_backend_pid() AS pid, nullif(current_setting('app.workspace_id', true), '') AS ws`;
    const inside = await inWorkspace(
      app.client,
      A,
      (tx) =>
        tx.$queryRaw<{ pid: number; ws: string }[]>`
        SELECT pg_backend_pid() AS pid, current_setting('app.workspace_id', true) AS ws`,
    );
    const after = await pid();
    expect(after[0]!.pid).toBe(inside[0]!.pid); // same physical connection (pool of 1)
    expect(inside[0]!.ws).toBe(A);
    expect(after[0]!.ws).toBeNull();

    // A rolled-back transaction must not leave the setting behind either.
    await expect(
      inWorkspace(app.client, A, async (tx) => {
        await tx.$queryRaw`SELECT 1`;
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');
    expect((await pid())[0]!.ws).toBeNull();
    expect(await app.client.$queryRaw`SELECT label FROM rls_probe`).toEqual([]);
  });

  it('a plain session-level SET by the app would leak, which is why only set_config(…, true) is used', async () => {
    // Documents the hazard the helper avoids: is_local = false survives the transaction.
    await app.client.$executeRaw`SELECT set_config('app.workspace_id', ${A}, false)`;
    const rows = await app.client.$queryRaw<{ label: string }[]>`SELECT label FROM rls_probe`;
    expect(labels(rows)).toEqual(['a1', 'a2']);
    await app.client.$executeRaw`RESET app.workspace_id`;
  });

  it('interleaved workspaces on a shared pool never see each other', async () => {
    const pooled = createPrisma({
      url: db.appUrl,
      poolMax: 4,
      statementTimeoutMs: 5_000,
      applicationName: 'test',
    });
    try {
      const runs = Array.from({ length: 40 }, (_, i) => {
        const ws = i % 2 ? A : B;
        return inWorkspace(pooled.client, ws, async (tx) => {
          const rows = await tx.$queryRaw<{ workspace_id: string }[]>`
            SELECT workspace_id::text FROM rls_probe, pg_sleep(0.005)`;
          return { ws, seen: new Set(rows.map((r) => r.workspace_id)) };
        });
      });
      for (const { ws, seen } of await Promise.all(runs)) expect([...seen]).toEqual([ws]);
    } finally {
      await pooled.close();
    }
  });

  it('rejects a workspace ID that is not a UUID before touching the database', async () => {
    await expect(inWorkspace(app.client, "x' OR 1=1 --", () => Promise.resolve())).rejects.toThrow(
      /UUID/,
    );
  });

  it('app_system bypasses RLS (worker system jobs only)', async () => {
    const rows = await system.client.$queryRaw<{ label: string }[]>`SELECT label FROM rls_probe`;
    expect(labels(rows)).toEqual(['a1', 'a2', 'b1']);
  });
});

describe('forWorkspace client extension', () => {
  // idempotency_records is the only Prisma model in F3, so this test DB gives it a temporary
  // policy keyed on the same setting to exercise the extension end to end.
  beforeAll(async () => {
    await sql(
      db.migratorUrl,
      `ALTER TABLE idempotency_records ENABLE ROW LEVEL SECURITY;
       ALTER TABLE idempotency_records FORCE ROW LEVEL SECURITY;
       CREATE POLICY probe ON idempotency_records
         USING (scope_key = current_setting('app.workspace_id', true))
         WITH CHECK (scope_key = current_setting('app.workspace_id', true));`,
    );
  });

  const record = (scopeKey: string, key: string) => ({
    scopeKey,
    idempotencyKey: key,
    route: 'POST /x',
    requestHash: 'f'.repeat(64),
    status: 'DONE' as const,
    expiresAt: new Date(Date.now() + 60_000),
  });

  it('sets the workspace on every model operation', async () => {
    const a = forWorkspace(app.client, A);
    const b = forWorkspace(app.client, B);
    await a.idempotencyRecord.create({ data: record(A, 'k1') });
    await b.idempotencyRecord.create({ data: record(B, 'k2') });
    await expect(a.idempotencyRecord.create({ data: record(B, 'k3') })).rejects.toThrow();

    expect((await a.idempotencyRecord.findMany()).map((r) => r.idempotencyKey)).toEqual(['k1']);
    expect((await b.idempotencyRecord.findMany()).map((r) => r.idempotencyKey)).toEqual(['k2']);
    expect(await app.client.idempotencyRecord.count()).toBe(0); // unscoped client: fail closed
  });
});

describe('normalize_ar_en (SQL) matches normalizeArEn (TypeScript)', () => {
  const fixed = [
    'أحمد إبراهيم',
    'آمنة',
    'ٱلقاهرة الجديدة',
    'مستشفى',
    'مؤسسة',
    'شاطئ',
    'مُحَمَّـــد',
    'شقة ٣ غرف ۲ حمام',
    '  New   CAIRO\u00A0Villa\t',
    'ÉCOLE İstanbul ẞ',
    'التجمع الخامس – ١٢٠ م²',
    'a\u2003b\u3000c\uFEFFd\u1680e',
    '',
    '   ',
    'Ⅻ ﷲ ﻻ',
    'emoji 🏠 شقة',
  ];
  const alphabet = Array.from(
    'ABCZabcz09 \t\n\u00A0\u2000\u200A\u202F\u3000\uFEFFأإآٱاىيةهؤوئءبتـًٌٍَُِّْٰ٠٩۰۹٫،؟İßé🏠',
  );
  let seed = 42;
  const rand = (n: number) => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed % n;
  };
  const fuzz = Array.from({ length: 500 }, () =>
    Array.from({ length: 1 + rand(24) }, () => alphabet[rand(alphabet.length)]).join(''),
  );

  it.each([
    ['fixed', fixed],
    ['fuzzed', fuzz],
  ])('%s inputs', async (_name, inputs) => {
    const rows = await sql<{ i: number; out: string }>(
      db.appUrl,
      'SELECT ord::int - 1 AS i, normalize_ar_en(v) AS out FROM unnest($1::text[]) WITH ORDINALITY AS t(v, ord)',
      [inputs],
    );
    expect(rows.map((r) => r.out)).toEqual(inputs.map(normalizeArEn));
  });
});
