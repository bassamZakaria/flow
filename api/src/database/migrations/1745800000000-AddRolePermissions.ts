import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRolePermissions1745800000000 implements MigrationInterface {
  name = 'AddRolePermissions1745800000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE role_permission (
        id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
        uuid CHAR(36) NOT NULL,
        workspace_id INT NOT NULL,
        role VARCHAR(16) NOT NULL,
        permission_key VARCHAR(64) NOT NULL,
        enabled TINYINT NOT NULL DEFAULT 0,
        created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
        updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
        UNIQUE KEY uq_role_permission_uuid (uuid),
        UNIQUE KEY uq_role_permission (workspace_id, role, permission_key),
        CONSTRAINT fk_role_permission_workspace FOREIGN KEY (workspace_id)
          REFERENCES workspace(id) ON DELETE CASCADE
      ) ENGINE=InnoDB
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP TABLE role_permission');
  }
}
