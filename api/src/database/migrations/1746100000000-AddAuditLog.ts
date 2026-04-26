import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class AddAuditLog1746100000000 implements MigrationInterface {
  name = 'AddAuditLog1746100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.createTable(
      new Table({
        name: 'audit_log',
        columns: [
          { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'uuid', type: 'varchar', length: '36', isUnique: true, isNullable: false },
          { name: 'workspace_uuid', type: 'varchar', length: '36', isNullable: true },
          { name: 'actor_user_uuid', type: 'varchar', length: '36', isNullable: true },
          { name: 'action', type: 'varchar', length: '64', isNullable: false },
          { name: 'resource_type', type: 'varchar', length: '32', isNullable: true },
          { name: 'resource_uuid', type: 'varchar', length: '36', isNullable: true },
          { name: 'metadata', type: 'text', isNullable: true },
          { name: 'ip_address', type: 'varchar', length: '64', isNullable: true },
          { name: 'user_agent', type: 'varchar', length: '512', isNullable: true },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'CURRENT_TIMESTAMP' },
        ],
      }),
      true,
    );
    await q.createIndex('audit_log', new TableIndex({ name: 'idx_audit_workspace_created', columnNames: ['workspace_uuid', 'created_at'] }));
    await q.createIndex('audit_log', new TableIndex({ name: 'idx_audit_actor_created', columnNames: ['actor_user_uuid', 'created_at'] }));
    await q.createIndex('audit_log', new TableIndex({ name: 'idx_audit_action_created', columnNames: ['action', 'created_at'] }));
  }

  async down(q: QueryRunner): Promise<void> {
    await q.dropTable('audit_log', true);
  }
}
