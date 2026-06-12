import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateClickupSync1777900000000 implements MigrationInterface {
  name = 'CreateClickupSync1777900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task_comment" ADD COLUMN IF NOT EXISTS "external_id" varchar(64) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_comment" ADD COLUMN IF NOT EXISTS "external_source" varchar(32) NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_task_comment_external_id" ON "task_comment" ("external_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "workspace_clickup_integration" (
        "id" SERIAL PRIMARY KEY,
        "uuid" varchar(36) NOT NULL,
        "workspace_id" integer NOT NULL,
        "api_token" varchar(255) NOT NULL,
        "clickup_team_id" varchar(64) NOT NULL,
        "clickup_team_name" varchar(255) NOT NULL,
        "last_sync_at" TIMESTAMP NULL,
        "auth_error" boolean NOT NULL DEFAULT false,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_workspace_clickup_integration_uuid" UNIQUE ("uuid"),
        CONSTRAINT "UQ_workspace_clickup_integration_workspace" UNIQUE ("workspace_id"),
        CONSTRAINT "FK_workspace_clickup_integration_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "clickup_list_mapping" (
        "id" SERIAL PRIMARY KEY,
        "uuid" varchar(36) NOT NULL,
        "integration_id" integer NOT NULL,
        "clickup_list_id" varchar(64) NOT NULL,
        "clickup_list_name" varchar(255) NOT NULL,
        "project_id" integer NOT NULL,
        "status_overrides" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_clickup_list_mapping_uuid" UNIQUE ("uuid"),
        CONSTRAINT "UQ_clickup_list_mapping_integration_list" UNIQUE ("integration_id", "clickup_list_id"),
        CONSTRAINT "FK_clickup_list_mapping_integration" FOREIGN KEY ("integration_id") REFERENCES "workspace_clickup_integration"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_clickup_list_mapping_project" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_list_mapping_integration" ON "clickup_list_mapping" ("integration_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_list_mapping_project" ON "clickup_list_mapping" ("project_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "clickup_sync_state" (
        "id" SERIAL PRIMARY KEY,
        "task_id" integer NOT NULL,
        "clickup_task_id" varchar(64) NOT NULL,
        "clickup_list_id" varchar(64) NOT NULL,
        "last_synced_at" TIMESTAMP NOT NULL,
        "snapshot" jsonb NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_clickup_sync_state_task" UNIQUE ("task_id"),
        CONSTRAINT "FK_clickup_sync_state_task" FOREIGN KEY ("task_id") REFERENCES "task"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_sync_state_clickup_task" ON "clickup_sync_state" ("clickup_task_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_sync_state_clickup_list" ON "clickup_sync_state" ("clickup_list_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "clickup_sync_run" (
        "id" SERIAL PRIMARY KEY,
        "uuid" varchar(36) NOT NULL,
        "integration_id" integer NOT NULL,
        "status" varchar(16) NOT NULL DEFAULT 'RUNNING',
        "started_at" TIMESTAMP NOT NULL,
        "finished_at" TIMESTAMP NULL,
        "stats" jsonb NULL,
        "error" text NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_clickup_sync_run_uuid" UNIQUE ("uuid"),
        CONSTRAINT "FK_clickup_sync_run_integration" FOREIGN KEY ("integration_id") REFERENCES "workspace_clickup_integration"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_sync_run_integration" ON "clickup_sync_run" ("integration_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "clickup_sync_conflict" (
        "id" SERIAL PRIMARY KEY,
        "uuid" varchar(36) NOT NULL,
        "task_id" integer NOT NULL,
        "sync_run_id" integer NOT NULL,
        "field_diffs" jsonb NOT NULL,
        "clickup_snapshot" jsonb NOT NULL,
        "resolution" varchar(16) NOT NULL DEFAULT 'OPEN',
        "resolved_by_id" integer NULL,
        "resolved_at" TIMESTAMP NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_clickup_sync_conflict_uuid" UNIQUE ("uuid"),
        CONSTRAINT "FK_clickup_sync_conflict_task" FOREIGN KEY ("task_id") REFERENCES "task"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_clickup_sync_conflict_run" FOREIGN KEY ("sync_run_id") REFERENCES "clickup_sync_run"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_clickup_sync_conflict_resolved_by" FOREIGN KEY ("resolved_by_id") REFERENCES "user"("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_sync_conflict_task" ON "clickup_sync_conflict" ("task_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_clickup_sync_conflict_resolution" ON "clickup_sync_conflict" ("resolution")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "clickup_sync_conflict"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "clickup_sync_run"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "clickup_sync_state"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "clickup_list_mapping"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "workspace_clickup_integration"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_task_comment_external_id"`);
    await queryRunner.query(`ALTER TABLE "task_comment" DROP COLUMN IF EXISTS "external_source"`);
    await queryRunner.query(`ALTER TABLE "task_comment" DROP COLUMN IF EXISTS "external_id"`);
  }
}
