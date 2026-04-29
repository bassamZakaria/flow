import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateDemoSessions1777500000000 implements MigrationInterface {
  name = 'CreateDemoSessions1777500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "demo_session" (
        "id" SERIAL NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "uuid" character varying(36) NOT NULL,
        "project_id" integer NOT NULL,
        "title" character varying(200) NOT NULL,
        "held_at" TIMESTAMP NOT NULL,
        "total_duration_minutes" integer NOT NULL,
        "session_note" text,
        "concluded_by_id" integer,
        "concluded_at" TIMESTAMP NOT NULL,
        CONSTRAINT "PK_demo_session" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_demo_session_uuid" ON "demo_session" ("uuid")`);
    await queryRunner.query(`CREATE INDEX "IDX_demo_session_project_id" ON "demo_session" ("project_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_demo_session_held_at" ON "demo_session" ("held_at")`);
    await queryRunner.query(`
      ALTER TABLE "demo_session"
      ADD CONSTRAINT "FK_demo_session_project"
      FOREIGN KEY ("project_id") REFERENCES "project"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "demo_session"
      ADD CONSTRAINT "FK_demo_session_concluded_by"
      FOREIGN KEY ("concluded_by_id") REFERENCES "user"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE TABLE "demo_session_task" (
        "id" SERIAL NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "uuid" character varying(36) NOT NULL,
        "demo_session_id" integer NOT NULL,
        "task_id" integer NOT NULL,
        "duration_minutes" integer NOT NULL,
        "task_note" text,
        "time_entry_id" integer,
        "task_comment_id" integer,
        CONSTRAINT "PK_demo_session_task" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_demo_session_task_session_task" UNIQUE ("demo_session_id", "task_id")
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_demo_session_task_uuid" ON "demo_session_task" ("uuid")`);
    await queryRunner.query(`CREATE INDEX "IDX_demo_session_task_session_id" ON "demo_session_task" ("demo_session_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_demo_session_task_task_id" ON "demo_session_task" ("task_id")`);
    await queryRunner.query(`
      ALTER TABLE "demo_session_task"
      ADD CONSTRAINT "FK_demo_session_task_session"
      FOREIGN KEY ("demo_session_id") REFERENCES "demo_session"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "demo_session_task"
      ADD CONSTRAINT "FK_demo_session_task_task"
      FOREIGN KEY ("task_id") REFERENCES "task"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "demo_session_task"
      ADD CONSTRAINT "FK_demo_session_task_time_entry"
      FOREIGN KEY ("time_entry_id") REFERENCES "time_entry"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "demo_session_task"
      ADD CONSTRAINT "FK_demo_session_task_comment"
      FOREIGN KEY ("task_comment_id") REFERENCES "task_comment"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "demo_session_task"`);
    await queryRunner.query(`DROP TABLE "demo_session"`);
  }
}
