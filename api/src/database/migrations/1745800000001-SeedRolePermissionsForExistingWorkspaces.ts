import { randomUUID } from 'node:crypto';
import { MigrationInterface, QueryRunner } from 'typeorm';

import { defaultEnabled, STORED_ROLES } from '@/apps/permissions/permission-defaults';
import { ALL_PERMISSION_KEYS } from '@/common/enums/permission.enums';

export class SeedRolePermissionsForExistingWorkspaces1745800000001
  implements MigrationInterface
{
  name = 'SeedRolePermissionsForExistingWorkspaces1745800000001';

  async up(queryRunner: QueryRunner): Promise<void> {
    const workspaces: Array<{ id: number }> = await queryRunner.query(
      'SELECT id FROM "workspace"',
    );

    for (const ws of workspaces) {
      for (const role of STORED_ROLES) {
        for (const key of ALL_PERMISSION_KEYS) {
          try {
            await queryRunner.query(
              'INSERT INTO "role_permission" (uuid, workspace_id, role, permission_key, enabled, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
              [randomUUID(), ws.id, role, key, defaultEnabled(role, key)],
            );
          } catch (err) {
            const msg = (err as Error)?.message ?? '';
            if (!/unique|duplicate/i.test(msg)) throw err;
          }
        }
      }
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DELETE FROM "role_permission"');
  }
}
