import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddCommittedTotalPlannedMinutesToDailyPlan1777810000000
  implements MigrationInterface
{
  name = 'AddCommittedTotalPlannedMinutesToDailyPlan1777810000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "daily_plan" ADD COLUMN IF NOT EXISTS "committed_total_planned_minutes" integer NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "daily_plan" DROP COLUMN IF EXISTS "committed_total_planned_minutes"`,
    );
  }
}
