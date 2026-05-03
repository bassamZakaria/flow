import { MigrationInterface, QueryRunner } from 'typeorm';

export class MultiAssigneeOnLifecycleSteps1777700000000 implements MigrationInterface {
  name = 'MultiAssigneeOnLifecycleSteps1777700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task_lifecycle_step" ADD COLUMN "assignee_ids" text`,
    );
    await queryRunner.query(
      `UPDATE "task_lifecycle_step" SET "assignee_ids" = "assignee_id"::text WHERE "assignee_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_lifecycle_step" DROP CONSTRAINT IF EXISTS "FK_9ae24fbd5fa20841dc97fef8d09"`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_lifecycle_step" DROP COLUMN "assignee_id"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task_lifecycle_step" ADD COLUMN "assignee_id" integer`,
    );
    // Backfill from the first element of the comma-separated list.
    await queryRunner.query(
      `UPDATE "task_lifecycle_step" SET "assignee_id" = NULLIF(split_part("assignee_ids", ',', 1), '')::int WHERE "assignee_ids" IS NOT NULL AND "assignee_ids" <> ''`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_lifecycle_step" ADD CONSTRAINT "FK_9ae24fbd5fa20841dc97fef8d09" FOREIGN KEY ("assignee_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_lifecycle_step" DROP COLUMN "assignee_ids"`,
    );
  }
}
