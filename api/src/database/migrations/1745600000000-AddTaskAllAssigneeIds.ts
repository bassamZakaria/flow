import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTaskAllAssigneeIds1745600000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task" ADD COLUMN "all_assignee_ids" text NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "task" DROP COLUMN "all_assignee_ids"`);
  }
}
