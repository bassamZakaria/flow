import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCustomWorkflows1777284708920 implements MigrationInterface {
    name = 'AddCustomWorkflows1777284708920'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "workflow" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "deleted_at" TIMESTAMP, "workspace_id" integer NOT NULL, "name" character varying(120) NOT NULL, "description" character varying(500), "color" character varying(16) NOT NULL DEFAULT '#6366F1', "icon_name" character varying(64), "status" character varying(16) NOT NULL DEFAULT 'ACTIVE', "is_system" boolean NOT NULL DEFAULT false, "current_version_id" integer, "created_by_id" integer, CONSTRAINT "PK_eb5e4cc1a9ef2e94805b676751b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_e465741d8fca68c2e56a0eca28" ON "workflow" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_02d5c79b73a74f1fa72a43854c" ON "workflow" ("workspace_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_306e4ef50f3ac367ddfa29108a" ON "workflow" ("current_version_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_850de9126bf49cec75e10d05f3" ON "workflow" ("created_by_id") `);
        await queryRunner.query(`CREATE TABLE "workflow_version" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "workflow_id" integer NOT NULL, "version_number" integer NOT NULL, "status" character varying(16) NOT NULL DEFAULT 'DRAFT', "published_at" TIMESTAMP, "published_by_id" integer, "notes" text, CONSTRAINT "PK_e61d12662fd18f475bba2e86b7d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_73bcb6e66c5b2816b61c6a7a66" ON "workflow_version" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_153471a442f721e7aa4008d7c2" ON "workflow_version" ("workflow_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_61aa4938f88a565583fe2ce581" ON "workflow_version" ("published_by_id") `);
        await queryRunner.query(`CREATE TABLE "workflow_phase" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "workflow_version_id" integer NOT NULL, "name" character varying(80) NOT NULL, "color" character varying(16) NOT NULL DEFAULT '#6366F1', "position" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_db6189f587896662f3ff118fa4e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_41abc1054960d470447027c948" ON "workflow_phase" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_a16bee83471e28da32a12e31ff" ON "workflow_phase" ("workflow_version_id") `);
        await queryRunner.query(`CREATE TABLE "workflow_step" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "workflow_version_id" integer NOT NULL, "workflow_phase_id" integer NOT NULL, "name" character varying(120) NOT NULL, "behavior_kind" character varying(32) NOT NULL DEFAULT 'PLAIN', "position" integer NOT NULL DEFAULT '0', "default_estimated_minutes" integer, "default_assignee_role" character varying(64), "config" jsonb NOT NULL DEFAULT '{}', "canvas_x" double precision, "canvas_y" double precision, CONSTRAINT "PK_6c155e8aa140495dbf88eae4f4a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_ac7c12edcd17024801dcdf9105" ON "workflow_step" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_6afeb336f93277097199501254" ON "workflow_step" ("workflow_version_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_6985fbc786ca37195e518b530f" ON "workflow_step" ("workflow_phase_id") `);
        await queryRunner.query(`CREATE TABLE "workflow_transition" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "workflow_version_id" integer NOT NULL, "from_step_id" integer NOT NULL, "to_step_id" integer NOT NULL, "kind" character varying(16) NOT NULL DEFAULT 'FORWARD', "label" character varying(80), "condition" jsonb, CONSTRAINT "PK_9dcbde65e2386a8e8de78585df2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_83b716f27631016252dca89c26" ON "workflow_transition" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_64805aea9b7d6ab70571b96f7b" ON "workflow_transition" ("workflow_version_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_5a6f3cedbab6ae8ac616cec1e2" ON "workflow_transition" ("from_step_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_322bd40bd39cf0104572bc1887" ON "workflow_transition" ("to_step_id") `);
        await queryRunner.query(`CREATE TABLE "workflow_dependency" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "workflow_version_id" integer NOT NULL, "blocker_step_id" integer NOT NULL, "blocked_step_id" integer NOT NULL, CONSTRAINT "UQ_deb0c42d827a79fd1f387a93c7b" UNIQUE ("blocker_step_id", "blocked_step_id"), CONSTRAINT "PK_52325e34cd7a2f0f67b0f3cad65" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_cf6684cf85ddd6c21aeafcf98b" ON "workflow_dependency" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_5fe1e87509f94d9445534a9387" ON "workflow_dependency" ("workflow_version_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_e3836497ea4432a9fc379ea809" ON "workflow_dependency" ("blocker_step_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_905dd695b9581d914fe38b3798" ON "workflow_dependency" ("blocked_step_id") `);
        await queryRunner.query(`CREATE TABLE "workflow_assignment" ("id" SERIAL NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "uuid" character varying(36) NOT NULL, "project_id" integer NOT NULL, "workflow_id" integer NOT NULL, "workflow_version_id" integer NOT NULL, "assigned_by_id" integer, CONSTRAINT "UQ_897bab23c516fce19398a9e4324" UNIQUE ("project_id"), CONSTRAINT "PK_0e60705f33a77978e929d311b46" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_fc84ac1b18e2e00024adaaf6ec" ON "workflow_assignment" ("uuid") `);
        await queryRunner.query(`CREATE INDEX "IDX_897bab23c516fce19398a9e432" ON "workflow_assignment" ("project_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_d181256bc40e7e9dd48291048d" ON "workflow_assignment" ("workflow_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b0ead3b9633583cf433b0cf4c5" ON "workflow_assignment" ("workflow_version_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_18240d94ea46284b728ed717b4" ON "workflow_assignment" ("assigned_by_id") `);
        await queryRunner.query(`ALTER TABLE "task" DROP COLUMN "lifecycle_status"`);
        await queryRunner.query(`ALTER TABLE "task" DROP COLUMN "current_phase"`);
        await queryRunner.query(`ALTER TABLE "task_status_log" DROP COLUMN "from_step"`);
        await queryRunner.query(`ALTER TABLE "task_status_log" DROP COLUMN "to_step"`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" DROP COLUMN "step_key"`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" DROP COLUMN "phase_type"`);
        await queryRunner.query(`ALTER TABLE "task" ADD "workflow_version_id" integer`);
        await queryRunner.query(`ALTER TABLE "task" ADD "current_phase_id" integer`);
        await queryRunner.query(`ALTER TABLE "task" ADD "current_step_id" integer`);
        await queryRunner.query(`ALTER TABLE "task_status_log" ADD "from_workflow_step_id" integer`);
        await queryRunner.query(`ALTER TABLE "task_status_log" ADD "to_workflow_step_id" integer`);
        // Add nullable first, then set NOT NULL. Adding a NOT NULL column with no
        // default fails outright on a table that already holds rows. Any pre-existing
        // lifecycle rows belong to the old fixed-phase model (step_key/phase_type were
        // just dropped) and have no equivalent workflow_step_id, so clear them before
        // enforcing NOT NULL. On a fresh migration chain the table is empty and the
        // DELETE is a no-op.
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" ADD "workflow_step_id" integer`);
        await queryRunner.query(`DELETE FROM "task_lifecycle_step"`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" ALTER COLUMN "workflow_step_id" SET NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_3ce8c3fd4e1b2143c5a110d925" ON "task" ("workflow_version_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_e400457c0fb2b4bcf86f1716ce" ON "task" ("current_phase_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_0076289b7d5e794758fa5f0ac6" ON "task" ("current_step_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_f5318c0100dd5517f507f24696" ON "task_lifecycle_step" ("workflow_step_id") `);
        await queryRunner.query(`ALTER TABLE "workflow" ADD CONSTRAINT "FK_02d5c79b73a74f1fa72a43854cf" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow" ADD CONSTRAINT "FK_850de9126bf49cec75e10d05f32" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_version" ADD CONSTRAINT "FK_153471a442f721e7aa4008d7c2f" FOREIGN KEY ("workflow_id") REFERENCES "workflow"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_version" ADD CONSTRAINT "FK_61aa4938f88a565583fe2ce5812" FOREIGN KEY ("published_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_phase" ADD CONSTRAINT "FK_a16bee83471e28da32a12e31ff4" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_version"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_step" ADD CONSTRAINT "FK_6afeb336f93277097199501254e" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_version"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_step" ADD CONSTRAINT "FK_6985fbc786ca37195e518b530fc" FOREIGN KEY ("workflow_phase_id") REFERENCES "workflow_phase"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_transition" ADD CONSTRAINT "FK_64805aea9b7d6ab70571b96f7bb" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_version"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_transition" ADD CONSTRAINT "FK_5a6f3cedbab6ae8ac616cec1e24" FOREIGN KEY ("from_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_transition" ADD CONSTRAINT "FK_322bd40bd39cf0104572bc18874" FOREIGN KEY ("to_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_dependency" ADD CONSTRAINT "FK_5fe1e87509f94d9445534a93873" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_version"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_dependency" ADD CONSTRAINT "FK_e3836497ea4432a9fc379ea809a" FOREIGN KEY ("blocker_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_dependency" ADD CONSTRAINT "FK_905dd695b9581d914fe38b37982" FOREIGN KEY ("blocked_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" ADD CONSTRAINT "FK_897bab23c516fce19398a9e4324" FOREIGN KEY ("project_id") REFERENCES "project"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" ADD CONSTRAINT "FK_d181256bc40e7e9dd48291048db" FOREIGN KEY ("workflow_id") REFERENCES "workflow"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" ADD CONSTRAINT "FK_b0ead3b9633583cf433b0cf4c55" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_version"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" ADD CONSTRAINT "FK_18240d94ea46284b728ed717b40" FOREIGN KEY ("assigned_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" ADD CONSTRAINT "FK_f5318c0100dd5517f507f246960" FOREIGN KEY ("workflow_step_id") REFERENCES "workflow_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" DROP CONSTRAINT "FK_f5318c0100dd5517f507f246960"`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" DROP CONSTRAINT "FK_18240d94ea46284b728ed717b40"`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" DROP CONSTRAINT "FK_b0ead3b9633583cf433b0cf4c55"`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" DROP CONSTRAINT "FK_d181256bc40e7e9dd48291048db"`);
        await queryRunner.query(`ALTER TABLE "workflow_assignment" DROP CONSTRAINT "FK_897bab23c516fce19398a9e4324"`);
        await queryRunner.query(`ALTER TABLE "workflow_dependency" DROP CONSTRAINT "FK_905dd695b9581d914fe38b37982"`);
        await queryRunner.query(`ALTER TABLE "workflow_dependency" DROP CONSTRAINT "FK_e3836497ea4432a9fc379ea809a"`);
        await queryRunner.query(`ALTER TABLE "workflow_dependency" DROP CONSTRAINT "FK_5fe1e87509f94d9445534a93873"`);
        await queryRunner.query(`ALTER TABLE "workflow_transition" DROP CONSTRAINT "FK_322bd40bd39cf0104572bc18874"`);
        await queryRunner.query(`ALTER TABLE "workflow_transition" DROP CONSTRAINT "FK_5a6f3cedbab6ae8ac616cec1e24"`);
        await queryRunner.query(`ALTER TABLE "workflow_transition" DROP CONSTRAINT "FK_64805aea9b7d6ab70571b96f7bb"`);
        await queryRunner.query(`ALTER TABLE "workflow_step" DROP CONSTRAINT "FK_6985fbc786ca37195e518b530fc"`);
        await queryRunner.query(`ALTER TABLE "workflow_step" DROP CONSTRAINT "FK_6afeb336f93277097199501254e"`);
        await queryRunner.query(`ALTER TABLE "workflow_phase" DROP CONSTRAINT "FK_a16bee83471e28da32a12e31ff4"`);
        await queryRunner.query(`ALTER TABLE "workflow_version" DROP CONSTRAINT "FK_61aa4938f88a565583fe2ce5812"`);
        await queryRunner.query(`ALTER TABLE "workflow_version" DROP CONSTRAINT "FK_153471a442f721e7aa4008d7c2f"`);
        await queryRunner.query(`ALTER TABLE "workflow" DROP CONSTRAINT "FK_850de9126bf49cec75e10d05f32"`);
        await queryRunner.query(`ALTER TABLE "workflow" DROP CONSTRAINT "FK_02d5c79b73a74f1fa72a43854cf"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_f5318c0100dd5517f507f24696"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_0076289b7d5e794758fa5f0ac6"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e400457c0fb2b4bcf86f1716ce"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_3ce8c3fd4e1b2143c5a110d925"`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" DROP COLUMN "workflow_step_id"`);
        await queryRunner.query(`ALTER TABLE "task_status_log" DROP COLUMN "to_workflow_step_id"`);
        await queryRunner.query(`ALTER TABLE "task_status_log" DROP COLUMN "from_workflow_step_id"`);
        await queryRunner.query(`ALTER TABLE "task" DROP COLUMN "current_step_id"`);
        await queryRunner.query(`ALTER TABLE "task" DROP COLUMN "current_phase_id"`);
        await queryRunner.query(`ALTER TABLE "task" DROP COLUMN "workflow_version_id"`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" ADD "phase_type" character varying(16) NOT NULL DEFAULT 'DESIGN'`);
        await queryRunner.query(`ALTER TABLE "task_lifecycle_step" ADD "step_key" character varying(40) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "task_status_log" ADD "to_step" character varying(40) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "task_status_log" ADD "from_step" character varying(40)`);
        await queryRunner.query(`ALTER TABLE "task" ADD "current_phase" character varying(16) NOT NULL DEFAULT 'DESIGN'`);
        await queryRunner.query(`ALTER TABLE "task" ADD "lifecycle_status" character varying(40)`);
        await queryRunner.query(`DROP INDEX "public"."IDX_18240d94ea46284b728ed717b4"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b0ead3b9633583cf433b0cf4c5"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d181256bc40e7e9dd48291048d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_897bab23c516fce19398a9e432"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fc84ac1b18e2e00024adaaf6ec"`);
        await queryRunner.query(`DROP TABLE "workflow_assignment"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_905dd695b9581d914fe38b3798"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e3836497ea4432a9fc379ea809"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5fe1e87509f94d9445534a9387"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_cf6684cf85ddd6c21aeafcf98b"`);
        await queryRunner.query(`DROP TABLE "workflow_dependency"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_322bd40bd39cf0104572bc1887"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_5a6f3cedbab6ae8ac616cec1e2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_64805aea9b7d6ab70571b96f7b"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_83b716f27631016252dca89c26"`);
        await queryRunner.query(`DROP TABLE "workflow_transition"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6985fbc786ca37195e518b530f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_6afeb336f93277097199501254"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_ac7c12edcd17024801dcdf9105"`);
        await queryRunner.query(`DROP TABLE "workflow_step"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_a16bee83471e28da32a12e31ff"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_41abc1054960d470447027c948"`);
        await queryRunner.query(`DROP TABLE "workflow_phase"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_61aa4938f88a565583fe2ce581"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_153471a442f721e7aa4008d7c2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_73bcb6e66c5b2816b61c6a7a66"`);
        await queryRunner.query(`DROP TABLE "workflow_version"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_850de9126bf49cec75e10d05f3"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_306e4ef50f3ac367ddfa29108a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_02d5c79b73a74f1fa72a43854c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_e465741d8fca68c2e56a0eca28"`);
        await queryRunner.query(`DROP TABLE "workflow"`);
    }

}
