import { DataSource } from 'typeorm';
import { assertSafeTestDatabaseUrl } from './helpers/test-data-source';
import { SnakeNamingStrategy } from '@/config/typeorm-naming-strategy';
import { PG_SESSION_TIMEZONE } from '@/config/typeorm.config';

describe('Migrations', () => {
  it('build every table and column the entities need on an empty database', async () => {
    const url = process.env.DATABASE_URL!;
    assertSafeTestDatabaseUrl(url);
    const ds = new DataSource({
      type: 'postgres',
      url,
      namingStrategy: new SnakeNamingStrategy(),
      entities: [__dirname + '/../src/data-service/entities/**/*.entity.{ts,js}'],
      migrations: [__dirname + '/../src/database/migrations/*.{ts,js}'],
      extra: PG_SESSION_TIMEZONE,
    });
    await ds.initialize();
    try {
      await ds.dropDatabase();
      await ds.runMigrations();
      const pending = (await ds.driver.createSchemaBuilder().log()).upQueries.map((q) => q.query);
      expect(pending.filter((q) => /^CREATE TABLE|^ALTER TABLE "[^"]+" (ADD|ALTER COLUMN "[^"]+" TYPE) "?[a-z_]+"? /.test(q) && !/ADD CONSTRAINT/.test(q))).toEqual([]);
    } finally {
      await ds.dropDatabase();
      await ds.destroy();
    }
  });
});
