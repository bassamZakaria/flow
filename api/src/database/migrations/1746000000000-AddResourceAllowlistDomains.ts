import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class AddResourceAllowlistDomains1746000000000 implements MigrationInterface {
  name = 'AddResourceAllowlistDomains1746000000000';

  async up(q: QueryRunner): Promise<void> {
    await q.createTable(
      new Table({
        name: 'resource_allowlist_domain',
        columns: [
          {
            name: 'id',
            type: 'integer',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          { name: 'uuid', type: 'varchar', length: '36', isUnique: true, isNullable: false },
          { name: 'resource_type', type: 'varchar', length: '16', isNullable: false },
          { name: 'resource_uuid', type: 'varchar', length: '36', isNullable: false },
          { name: 'domain', type: 'varchar', length: '255', isNullable: false },
          {
            name: 'created_at',
            type: 'timestamp',
            isNullable: false,
            default: 'CURRENT_TIMESTAMP',
          },
        ],
        uniques: [
          {
            name: 'uq_allowlist_resource_domain',
            columnNames: ['resource_type', 'resource_uuid', 'domain'],
          },
        ],
      }),
      true,
    );
    await q.createIndex(
      'resource_allowlist_domain',
      new TableIndex({
        name: 'idx_allowlist_resource',
        columnNames: ['resource_type', 'resource_uuid'],
      }),
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.dropTable('resource_allowlist_domain', true);
  }
}
