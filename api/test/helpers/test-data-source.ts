import { DataSource, DataSourceOptions, EntitySchema } from 'typeorm';
import { PG_SESSION_TIMEZONE } from '@/config/typeorm.config';

type EntityClass = string | (new (...args: never[]) => unknown) | EntitySchema;

/**
 * Postgres-only test DataSource. Tests assume a real Postgres reachable at
 * `process.env.DATABASE_URL` (defaults to `postgres://flow:flow@localhost:5432/flow_test`).
 *
 * Start it locally with:
 *   docker compose up -d postgres
 *
 * Each call drops and recreates the schema so tests start from a clean slate.
 * Run tests serially (`jest --runInBand`) to avoid cross-suite interference.
 *
 * The `_test` suffix on the database name is enforced — refusing to drop
 * schema on anything else stops a stray DATABASE_URL from wiping a dev DB.
 */
export interface TestDataSourceOptions {
  entities: EntityClass[];
  options?: Partial<DataSourceOptions>;
}

const DEFAULT_TEST_URL = 'postgres://flow:flow@localhost:5432/flow_test';

export function assertSafeTestDatabaseUrl(url: string): void {
  let dbName: string;
  try {
    dbName = new URL(url).pathname.replace(/^\//, '');
  } catch {
    throw new Error(`Invalid DATABASE_URL for tests: ${url}`);
  }
  if (!/_test$/.test(dbName)) {
    throw new Error(
      `Refusing to drop schema on database "${dbName}" — test DATABASE_URL must point at a database whose name ends in "_test".`,
    );
  }
}

export async function createTestDataSource(opts: TestDataSourceOptions): Promise<DataSource> {
  const url = process.env.DATABASE_URL ?? DEFAULT_TEST_URL;
  assertSafeTestDatabaseUrl(url);
  const dsOptions = {
    type: 'postgres' as const,
    url,
    entities: opts.entities,
    synchronize: true,
    dropSchema: true,
    logging: false,
    extra: PG_SESSION_TIMEZONE,
    ...(opts.options ?? {}),
  } as DataSourceOptions;
  const ds = new DataSource(dsOptions);
  await ds.initialize();
  return ds;
}
