import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class AddRolePermissions1745800000000 implements MigrationInterface {
  name = 'AddRolePermissions1745800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'role_permission',
        columns: [
          { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'uuid', type: 'varchar', length: '36', isUnique: true, isNullable: false },
          { name: 'workspace_id', type: 'integer', isNullable: false },
          { name: 'role', type: 'varchar', length: '16', isNullable: false },
          { name: 'permission_key', type: 'varchar', length: '64', isNullable: false },
          { name: 'enabled', type: 'boolean', isNullable: false, default: false },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'CURRENT_TIMESTAMP' },
        ],
        uniques: [
          { name: 'uq_role_permission', columnNames: ['workspace_id', 'role', 'permission_key'] },
        ],
        foreignKeys: [
          {
            name: 'fk_role_permission_workspace',
            columnNames: ['workspace_id'],
            referencedTableName: 'workspace',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
        ],
      }),
      true,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('role_permission', true);
  }
}
