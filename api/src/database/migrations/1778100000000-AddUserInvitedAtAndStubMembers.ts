import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserInvitedAtAndStubMembers1778100000000
  implements MigrationInterface
{
  name = 'AddUserInvitedAtAndStubMembers1778100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "invited_at" TIMESTAMP NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_user_invited_at" ON "user" ("invited_at") WHERE invited_at IS NOT NULL`,
    );

    // Backfill: for every PENDING invitation, ensure a stub User row exists
    // and a WorkspaceMember row exists. Keyed by lower-cased email.
    await queryRunner.query(`
      INSERT INTO "user" (uuid, email, first_name, last_name, is_active, invited_at, created_at, updated_at)
      SELECT
        gen_random_uuid(),
        LOWER(i.email),
        '',
        '',
        true,
        i.created_at,
        i.created_at,
        i.created_at
      FROM "workspace_invitation" i
      WHERE i.status = 'PENDING'
        AND NOT EXISTS (
          SELECT 1 FROM "user" u WHERE LOWER(u.email) = LOWER(i.email)
        )
    `);

    await queryRunner.query(`
      INSERT INTO "workspace_member" (uuid, workspace_id, user_id, role, created_at, updated_at)
      SELECT
        gen_random_uuid(),
        i.workspace_id,
        u.id,
        i.role,
        i.created_at,
        i.created_at
      FROM "workspace_invitation" i
      JOIN "user" u ON LOWER(u.email) = LOWER(i.email)
      WHERE i.status = 'PENDING'
        AND NOT EXISTS (
          SELECT 1 FROM "workspace_member" wm
          WHERE wm.workspace_id = i.workspace_id AND wm.user_id = u.id
        )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_user_invited_at"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "invited_at"`);
    // Backfilled stub Users / member rows are intentionally left in place.
  }
}
