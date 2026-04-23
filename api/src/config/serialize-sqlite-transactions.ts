import { DataSource, EntityManager, QueryRunner } from 'typeorm';

/**
 * The `sqlite3` driver exposes a single underlying connection shared by all
 * QueryRunners. TypeORM's per-runner BEGIN/COMMIT therefore race on that
 * single connection under concurrent requests, surfacing as:
 *   - "cannot start a transaction within a transaction"
 *   - "Transaction is not started yet"
 *
 * We serialize DataSource.transaction(...) calls with a simple promise chain
 * so transactions run one-at-a-time in this process. Safe for dev; Postgres
 * does not need this (separate connections per runner).
 */
export function serializeSqliteTransactions(dataSource: DataSource): void {
  if (dataSource.options.type !== 'sqlite' && dataSource.options.type !== 'better-sqlite3') {
    return;
  }

  let chain: Promise<unknown> = Promise.resolve();
  const original = dataSource.transaction.bind(dataSource) as (
    ...args: unknown[]
  ) => Promise<unknown>;

  // Overwrite with a serialized wrapper. Matches all overloads (isolation,
  // runner, etc.) by passing args through unchanged.
  (dataSource as unknown as { transaction: (...args: unknown[]) => Promise<unknown> }).transaction =
    function serialized(...args: unknown[]) {
      const next = chain.then(
        () => original(...args),
        () => original(...args),
      );
      chain = next.catch(() => undefined);
      return next;
    };
}

// Unused types kept so TS narrows if consumers type-check the DataSource
export type { EntityManager, QueryRunner };
