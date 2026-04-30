import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * M5 from AUDIT-2026-04-29: align entities with the BaseEntity contract.
 *
 * `workspace_invitation` and `role_permission` already had `updated_at` in
 * the initial schema, so only `resource_allowlist_domain` needs a column
 * added here. The entity-level refactor (extends BaseEntity) is the rest of
 * the change and lives in the entity files.
 */
export class AddUpdatedAtToWorkspaceTables1777482721466 implements MigrationInterface {
  name = 'AddUpdatedAtToWorkspaceTables1777482721466';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resource_allowlist_domain" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMP NOT NULL DEFAULT now()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resource_allowlist_domain" DROP COLUMN IF EXISTS "updated_at"`,
    );
  }
}
