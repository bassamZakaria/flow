import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserIsSystemAdmin1781300000000 implements MigrationInterface {
  name = 'AddUserIsSystemAdmin1781300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "is_system_admin" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "is_system_admin"`);
  }
}
