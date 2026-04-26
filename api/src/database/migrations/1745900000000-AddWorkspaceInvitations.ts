import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class AddWorkspaceInvitations1745900000000 implements MigrationInterface {
  name = 'AddWorkspaceInvitations1745900000000';

  async up(q: QueryRunner): Promise<void> {
    await q.createTable(
      new Table({
        name: 'workspace_invitation',
        columns: [
          { name: 'id', type: 'integer', isPrimary: true, isGenerated: true, generationStrategy: 'increment' },
          { name: 'uuid', type: 'varchar', length: '36', isUnique: true, isNullable: false },
          { name: 'workspace_id', type: 'integer', isNullable: false },
          { name: 'email', type: 'varchar', length: '320', isNullable: false },
          { name: 'role', type: 'varchar', length: '16', isNullable: false },
          { name: 'token_hash', type: 'varchar', length: '128', isNullable: false },
          { name: 'expires_at', type: 'timestamp', isNullable: false },
          { name: 'status', type: 'varchar', length: '16', isNullable: false, default: "'PENDING'" },
          { name: 'mode', type: 'varchar', length: '16', isNullable: false, default: "'EMAIL_LINK'" },
          { name: 'invited_by_user_id', type: 'integer', isNullable: true },
          { name: 'accepted_at', type: 'timestamp', isNullable: true },
          { name: 'created_at', type: 'timestamp', isNullable: false, default: 'CURRENT_TIMESTAMP' },
          { name: 'updated_at', type: 'timestamp', isNullable: false, default: 'CURRENT_TIMESTAMP' },
        ],
        foreignKeys: [
          {
            name: 'fk_wsi_workspace',
            columnNames: ['workspace_id'],
            referencedTableName: 'workspace',
            referencedColumnNames: ['id'],
            onDelete: 'CASCADE',
          },
          {
            name: 'fk_wsi_invited_by',
            columnNames: ['invited_by_user_id'],
            referencedTableName: 'user',
            referencedColumnNames: ['id'],
            onDelete: 'SET NULL',
          },
        ],
      }),
      true,
    );
    await q.createIndex(
      'workspace_invitation',
      new TableIndex({
        name: 'idx_workspace_invitation_email_status',
        columnNames: ['email', 'status'],
      }),
    );
  }

  async down(q: QueryRunner): Promise<void> {
    await q.dropTable('workspace_invitation', true);
  }
}
