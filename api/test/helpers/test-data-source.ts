import { DataSource, DataSourceOptions, EntitySchema } from 'typeorm';

type EntityClass = string | Function | EntitySchema;

/**
 * Postgres-only test DataSource. Tests assume a real Postgres reachable at
 * `process.env.DATABASE_URL` (defaults to `postgres://flow:flow@localhost:5432/flow_test`).
 *
 * Start it locally with:
 *   docker compose up -d postgres
 *
 * Each call drops and recreates the schema so tests start from a clean slate.
 * Run tests serially (`jest --runInBand`) to avoid cross-suite interference.
 */
export interface TestDataSourceOptions {
  entities: EntityClass[];
  options?: Partial<DataSourceOptions>;
}

export async function createTestDataSource(opts: TestDataSourceOptions): Promise<DataSource> {
  const dsOptions = {
    type: 'postgres' as const,
    url: process.env.DATABASE_URL ?? 'postgres://flow:flow@localhost:5432/flow_test',
    entities: opts.entities,
    synchronize: true,
    dropSchema: true,
    logging: false,
    ...(opts.options ?? {}),
  } as DataSourceOptions;
  const ds = new DataSource(dsOptions);
  await ds.initialize();
  return ds;
}
