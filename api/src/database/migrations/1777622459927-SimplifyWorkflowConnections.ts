import { MigrationInterface, QueryRunner } from 'typeorm';

export class SimplifyWorkflowConnections1777622459927 implements MigrationInterface {
  name = 'SimplifyWorkflowConnections1777622459927';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Drop the dependency table entirely (and its indexes/constraints).
    await queryRunner.query(`DROP TABLE IF EXISTS "workflow_dependency"`);

    // 2. Rename the transition table.
    await queryRunner.query(
      `ALTER TABLE "workflow_transition" RENAME TO "workflow_connection"`,
    );

    // 3. Drop kind and condition columns; they are gone in the new model.
    await queryRunner.query(
      `ALTER TABLE "workflow_connection" DROP COLUMN IF EXISTS "kind"`,
    );
    await queryRunner.query(
      `ALTER TABLE "workflow_connection" DROP COLUMN IF EXISTS "condition"`,
    );

    // 4. Add a CHECK to forbid self-connections.
    await queryRunner.query(
      `ALTER TABLE "workflow_connection"
         ADD CONSTRAINT "CK_workflow_connection_no_self"
         CHECK ("from_step_id" <> "to_step_id")`,
    );

    // 5. Add the per-workflow enforcement toggle.
    await queryRunner.query(
      `ALTER TABLE "workflow"
         ADD COLUMN "enforce_connections" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "workflow" DROP COLUMN "enforce_connections"`);
    await queryRunner.query(`ALTER TABLE "workflow_connection" DROP CONSTRAINT IF EXISTS "CK_workflow_connection_no_self"`);
    await queryRunner.query(`ALTER TABLE "workflow_connection" ADD COLUMN "condition" jsonb`);
    await queryRunner.query(`ALTER TABLE "workflow_connection" ADD COLUMN "kind" varchar(16) NOT NULL DEFAULT 'FORWARD'`);
    await queryRunner.query(`ALTER TABLE "workflow_connection" RENAME TO "workflow_transition"`);
    await queryRunner.query(`CREATE TABLE "workflow_dependency" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "workflow_version_id" integer NOT NULL, "blocker_step_id" integer NOT NULL, "blocked_step_id" integer NOT NULL, CONSTRAINT "UQ_deb0c42d827a79fd1f387a93c7b" UNIQUE ("blocker_step_id", "blocked_step_id"), CONSTRAINT "PK_52325e34cd7a2f0f67b0f3cad65" PRIMARY KEY ("id"))`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_cf6684cf85ddd6c21aeafcf98b" ON "workflow_dependency" ("uuid")`);
    await queryRunner.query(`CREATE INDEX "IDX_5fe1e87509f94d9445534a9387" ON "workflow_dependency" ("workflow_version_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_e3836497ea4432a9fc379ea809" ON "workflow_dependency" ("blocker_step_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_905dd695b9581d914fe38b3798" ON "workflow_dependency" ("blocked_step_id")`);
    await queryRunner.query(`ALTER TABLE "workflow_dependency" ADD CONSTRAINT "FK_5fe1e87509f94d9445534a93873" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_version"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "workflow_dependency" ADD CONSTRAINT "FK_e3836497ea4432a9fc379ea809a" FOREIGN KEY ("blocker_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "workflow_dependency" ADD CONSTRAINT "FK_905dd695b9581d914fe38b37982" FOREIGN KEY ("blocked_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }
}
