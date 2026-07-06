import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserIsSystemAdmin1781300000000 implements MigrationInterface {
  name = 'AddUserIsSystemAdmin1781300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Real platform-admin flag. Previously @SystemAdmin was granted to anyone
    // holding Owner/Admin in ANY workspace, which any user could self-provision
    // by creating a throwaway workspace. This flag is set deliberately per user.
    await queryRunner.query(
      `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "is_system_admin" boolean NOT NULL DEFAULT false`,
    );
    // Grant the seeded workspace owner (see 1777400000000-…SeedOwner) the initial
    // platform-admin flag, so @SystemAdmin routes (user CRUD, HR approvals) have
    // an admin immediately after deploy. Others are granted deliberately.
    await queryRunner.query(
      `UPDATE "user" SET "is_system_admin" = true WHERE LOWER(email) = 'alex@example.com'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "is_system_admin"`);
  }
}
