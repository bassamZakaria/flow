import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserGithubLogin1778200000000 implements MigrationInterface {
  name = 'AddUserGithubLogin1778200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "github_login" VARCHAR(100) NULL`,
    );
    // Case-insensitive uniqueness — one Flow user per GitHub identity.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "ux_user_github_login_lower" ON "user" (LOWER("github_login")) WHERE "github_login" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "ux_user_github_login_lower"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "github_login"`);
  }
}
