import { Prisma, type PrismaClient } from '../../generated/prisma/client.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A transaction whose `app.workspace_id` is set; RLS policies only see that workspace's rows. */
export type WorkspaceTx = Prisma.TransactionClient;

export interface WorkspaceTxOptions {
  timeout?: number;
  maxWait?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
}

/** Workspace IDs come from the resolved membership, never from the client; still, check the shape. */
export function assertWorkspaceId(workspaceId: string): void {
  if (!UUID.test(workspaceId)) throw new Error('workspaceId must be a UUID');
}

const setWorkspace = (db: Pick<PrismaClient, '$executeRaw'>, workspaceId: string) =>
  db.$executeRaw`SELECT set_config('app.workspace_id', ${workspaceId}, true)`;

/**
 * Runs `fn` in one interactive transaction scoped to a workspace. The setting is
 * transaction-local, so it ends with the transaction and never leaks to the next user of the
 * pooled connection. Use this for services that run several statements.
 */
export async function inWorkspace<T>(
  client: PrismaClient,
  workspaceId: string,
  fn: (tx: WorkspaceTx) => Promise<T>,
  options?: WorkspaceTxOptions,
): Promise<T> {
  assertWorkspaceId(workspaceId);
  return client.$transaction(async (tx) => {
    await setWorkspace(tx, workspaceId);
    return fn(tx);
  }, options);
}

/**
 * A client whose every model operation runs in its own batch transaction that sets the
 * workspace first (the Prisma client-extension pattern for RLS). Convenient for single
 * queries; do not call `$transaction` on it — use `inWorkspace` instead.
 */
export function forWorkspace(client: PrismaClient, workspaceId: string) {
  assertWorkspaceId(workspaceId);
  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query }) {
          const [, result] = await client.$transaction([
            setWorkspace(client, workspaceId),
            query(args),
          ]);
          return result;
        },
      },
    },
  });
}
