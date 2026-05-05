import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDailyPlan1777800000000 implements MigrationInterface {
  name = 'CreateDailyPlan1777800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "timezone" varchar(64) NOT NULL DEFAULT 'UTC'`,
    );
    await queryRunner.query(
      `ALTER TABLE "workspace" ADD COLUMN IF NOT EXISTS "default_workday_minutes" integer NOT NULL DEFAULT 480`,
    );

    await queryRunner.query(`
      CREATE TABLE "daily_plan" (
        "id" SERIAL PRIMARY KEY,
        "uuid" varchar(36) NOT NULL,
        "user_id" integer NOT NULL,
        "workspace_id" integer NOT NULL,
        "plan_date" date NOT NULL,
        "user_tz" varchar(64) NOT NULL,
        "committed_at" TIMESTAMP NULL,
        "total_planned_minutes" integer NOT NULL DEFAULT 0,
        "actual_minutes" integer NULL,
        "eta_accuracy_pct" decimal(4,3) NULL,
        "rollup_algo_version" integer NOT NULL DEFAULT 1,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_daily_plan_uuid" UNIQUE ("uuid"),
        CONSTRAINT "UQ_daily_plan_user_date" UNIQUE ("user_id", "plan_date"),
        CONSTRAINT "FK_daily_plan_user" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_daily_plan_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_daily_plan_workspace_date" ON "daily_plan" ("workspace_id", "plan_date")`,
    );

    await queryRunner.query(`
      CREATE TABLE "daily_plan_item" (
        "id" SERIAL PRIMARY KEY,
        "uuid" varchar(36) NOT NULL,
        "plan_id" integer NOT NULL,
        "task_id" integer NULL,
        "position" integer NOT NULL DEFAULT 0,
        "planned_minutes" integer NULL,
        "status" varchar(16) NOT NULL DEFAULT 'planned',
        "is_private" boolean NOT NULL DEFAULT false,
        "started_at" TIMESTAMP NULL,
        "completed_at" TIMESTAMP NULL,
        "actual_minutes" integer NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_daily_plan_item_uuid" UNIQUE ("uuid"),
        CONSTRAINT "UQ_daily_plan_item_plan_task" UNIQUE ("plan_id", "task_id"),
        CONSTRAINT "FK_daily_plan_item_plan" FOREIGN KEY ("plan_id") REFERENCES "daily_plan"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_daily_plan_item_task" FOREIGN KEY ("task_id") REFERENCES "task"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_daily_plan_item_plan_pos" ON "daily_plan_item" ("plan_id", "position")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_daily_plan_item_task_open" ON "daily_plan_item" ("task_id") WHERE "completed_at" IS NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "daily_plan_revision" (
        "id" SERIAL PRIMARY KEY,
        "plan_id" integer NOT NULL,
        "changed_at" TIMESTAMP NOT NULL DEFAULT now(),
        "change_kind" varchar(32) NOT NULL,
        "payload" jsonb NOT NULL,
        CONSTRAINT "FK_daily_plan_revision_plan" FOREIGN KEY ("plan_id") REFERENCES "daily_plan"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_daily_plan_revision_plan_time" ON "daily_plan_revision" ("plan_id", "changed_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_plan_revision"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_plan_item"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "daily_plan"`);
    await queryRunner.query(`ALTER TABLE "workspace" DROP COLUMN IF EXISTS "default_workday_minutes"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "timezone"`);
  }
}
