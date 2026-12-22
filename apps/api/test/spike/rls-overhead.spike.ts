/**
 * Slice F3 spike (K12, ADR-0004): what does RLS cost with Prisma + a node-postgres pool?
 *
 * Data at the NFR-09 demo scale for the largest workspace table: 500k charge-like rows over
 * 200 workspaces. Each variant runs the same two queries from 20 concurrent callers over a
 * pool of 10 connections:
 *   Q1  page of 25 by due date for one workspace (typical list endpoint)
 *   Q2  sum of open amounts for one workspace (~2,500 rows, typical dashboard figure)
 * Variants:
 *   V0  app_system, plain statement                           (baseline: no tx, no RLS)
 *   V1  app_system, batch tx [set_config, query]              (transaction cost, no RLS)
 *   V2  app_user,   batch tx [set_config, query]              (forWorkspace pattern + RLS)
 *   V3  app_user,   interactive tx: set_config; query         (inWorkspace pattern + RLS)
 */
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import pg from 'pg';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { type PrismaClient } from '../../src/generated/prisma/client.js';
import { createPrisma, type PrismaHandle } from '../../src/platform/database/prisma-factory.js';
import { inWorkspace } from '../../src/platform/database/workspace-scope.js';
import { startPostgres, type TestDatabase } from '../support/postgres-container.js';

const WORKSPACES = 200;
const ROWS_PER_WORKSPACE = 2_500;
const CONCURRENCY = Number(process.env.SPIKE_CONCURRENCY ?? 20);
const POOL = 10;
const ITERATIONS = 3_000;
const WARMUP = 300;

let db: TestDatabase;
let app: PrismaHandle;
let system: PrismaHandle;
const workspaces = Array.from({ length: WORKSPACES }, () => randomUUID());

async function sql(url: string, text: string, values: unknown[] = []) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(text, values)).rows as Record<string, unknown>[];
  } finally {
    await client.end();
  }
}

beforeAll(async () => {
  db = await startPostgres();
  await sql(
    db.migratorUrl,
    `CREATE TABLE spike_charges (
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       workspace_id uuid NOT NULL,
       lease_id uuid NOT NULL,
       due_date date NOT NULL,
       amount numeric(14,2) NOT NULL,
       status text NOT NULL,
       created_at timestamptz NOT NULL DEFAULT now()
     );
     CREATE INDEX ON spike_charges (workspace_id, due_date DESC);
     SELECT app_enable_workspace_rls('spike_charges');`,
  );
  await sql(
    db.systemUrl,
    `INSERT INTO spike_charges (workspace_id, lease_id, due_date, amount, status)
     SELECT w, gen_random_uuid(), date '2024-01-01' + (i % 1000),
            (100 + (i % 9000))::numeric(14,2), CASE WHEN i % 3 = 0 THEN 'PAID' ELSE 'OPEN' END
     FROM unnest($1::uuid[]) AS w, generate_series(1, $2::int) AS i`,
    [workspaces, ROWS_PER_WORKSPACE],
  );
  await sql(db.migratorUrl, 'ANALYZE spike_charges');
  const opts = { poolMax: POOL, statementTimeoutMs: 10_000, applicationName: 'spike' };
  app = createPrisma({ url: db.appUrl, ...opts });
  system = createPrisma({ url: db.systemUrl, ...opts });
});

afterAll(async () => {
  await app?.close();
  await system?.close();
  await db?.stop();
});

type Query = (c: Pick<PrismaClient, '$queryRaw'>, ws: string) => Promise<unknown>;
const q1: Query = (c, ws) =>
  c.$queryRaw`SELECT id, due_date, amount, status FROM spike_charges
              WHERE workspace_id = ${ws}::uuid ORDER BY due_date DESC LIMIT 25`;
const q2: Query = (c, ws) =>
  c.$queryRaw`SELECT sum(amount) FROM spike_charges
              WHERE workspace_id = ${ws}::uuid AND status = 'OPEN'`;

const setWs = (c: PrismaClient, ws: string) =>
  c.$executeRaw`SELECT set_config('app.workspace_id', ${ws}, true)`;

const variants: Record<string, (q: Query, ws: string) => Promise<unknown>> = {
  'V0 system, plain': (q, ws) => q(system.client, ws),
  'V1 system, batch tx': (q, ws) =>
    system.client.$transaction([setWs(system.client, ws), q(system.client, ws) as never]),
  'V2 app_user + RLS, batch tx': (q, ws) =>
    app.client.$transaction([setWs(app.client, ws), q(app.client, ws) as never]),
  'V3 app_user + RLS, interactive tx': (q, ws) => inWorkspace(app.client, ws, (tx) => q(tx, ws)),
};

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;
}

async function measure(run: (q: Query, ws: string) => Promise<unknown>, q: Query) {
  const timings: number[] = [];
  let next = 0;
  const total = WARMUP + ITERATIONS;
  const started = performance.now();
  let measuredStart = started;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < total) {
        const i = next++;
        if (i === WARMUP) measuredStart = performance.now();
        const t = performance.now();
        await run(q, workspaces[i % WORKSPACES]!);
        if (i >= WARMUP) timings.push(performance.now() - t);
      }
    }),
  );
  const seconds = (performance.now() - measuredStart) / 1000;
  timings.sort((a, b) => a - b);
  return {
    p50: percentile(timings, 50),
    p95: percentile(timings, 95),
    p99: percentile(timings, 99),
    rps: ITERATIONS / seconds,
  };
}

it('measures RLS overhead and confirms the index is used under RLS', async () => {
  const plan = await inWorkspace(app.client, workspaces[0]!, (tx) =>
    tx.$queryRawUnsafe<{ 'QUERY PLAN': string }[]>(
      `EXPLAIN SELECT id FROM spike_charges WHERE workspace_id = '${workspaces[0]}'::uuid
       ORDER BY due_date DESC LIMIT 25`,
    ),
  );
  const planText = plan.map((r) => r['QUERY PLAN']).join('\n');
  expect(planText).toMatch(/Index Scan/);

  // Correctness under load: RLS must still return exactly one workspace's rows.
  const counts = await inWorkspace(
    app.client,
    workspaces[1]!,
    (tx) => tx.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM spike_charges`,
  );
  expect(Number(counts[0]!.n)).toBe(ROWS_PER_WORKSPACE);

  const rows: string[] = [];
  const results: Record<string, unknown> = {};
  for (const [qName, q] of [
    ['Q1 page of 25', q1],
    ['Q2 sum ~2.5k rows', q2],
  ] as const) {
    for (const [vName, run] of Object.entries(variants)) {
      const r = await measure(run, q);
      results[`${qName} | ${vName}`] = r;
      rows.push(
        `| ${qName} | ${vName} | ${r.p50.toFixed(2)} | ${r.p95.toFixed(2)} | ${r.p99.toFixed(2)} | ${Math.round(r.rps)} |`,
      );
    }
  }
  const table = [
    `PostgreSQL ${String((await sql(db.adminUrl, 'SHOW server_version'))[0]!.server_version)}, ` +
      `${WORKSPACES * ROWS_PER_WORKSPACE} rows / ${WORKSPACES} workspaces, ` +
      `concurrency ${CONCURRENCY}, pool ${POOL}, ${ITERATIONS} timed calls per cell`,
    '',
    '| Query | Variant | p50 ms | p95 ms | p99 ms | calls/s |',
    '|---|---|---|---|---|---|',
    ...rows,
    '',
    'Plan under RLS (Q1):',
    planText,
  ].join('\n');
  console.log(`\n${table}\n`);
  if (process.env.SPIKE_OUT)
    writeFileSync(process.env.SPIKE_OUT, JSON.stringify({ results, table }, null, 2));
});
