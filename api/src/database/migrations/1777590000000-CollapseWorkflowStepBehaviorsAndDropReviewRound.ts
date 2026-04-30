import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Collapse `WorkflowStepBehavior` from five values down to three:
 *   Plain, Gate (renamed from PendingGate), Terminal.
 *
 * - `REVIEW` → `PLAIN`. Multi-round review tracking removed; reviews are
 *   now modeled as ordinary Plain steps with Bounce edges.
 * - `BOUNCE_CHECKPOINT` → `PLAIN`. Bounce is now purely an edge concept
 *   (`WorkflowTransitionKind.Bounce`); a step is a bounce source iff it
 *   has an outgoing Bounce edge.
 * - `PENDING_GATE` → `GATE`. Renamed for clarity.
 *
 * Drops the now-orphan `review_round` table.
 */
export class CollapseWorkflowStepBehaviorsAndDropReviewRound1777590000000
  implements MigrationInterface
{
  name = 'CollapseWorkflowStepBehaviorsAndDropReviewRound1777590000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "workflow_step" SET "behavior_kind" = 'PLAIN' WHERE "behavior_kind" IN ('REVIEW', 'BOUNCE_CHECKPOINT')`,
    );
    await queryRunner.query(
      `UPDATE "workflow_step" SET "behavior_kind" = 'GATE' WHERE "behavior_kind" = 'PENDING_GATE'`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "review_round"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "workflow_step" SET "behavior_kind" = 'PENDING_GATE' WHERE "behavior_kind" = 'GATE'`,
    );
    // Re-create the table empty; lost data cannot be recovered.
    await queryRunner.query(
      `CREATE TABLE "review_round" (
        "id" SERIAL NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "uuid" character varying(36) NOT NULL,
        "task_lifecycle_step_id" integer NOT NULL,
        "round_number" integer NOT NULL,
        "status" character varying(24) NOT NULL DEFAULT 'PENDING',
        "reviewer_id" integer,
        "started_at" TIMESTAMP,
        "completed_at" TIMESTAMP,
        "feedback" text,
        CONSTRAINT "PK_c661407d15ad2b572f84ad9a1fe" PRIMARY KEY ("id")
      )`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_866f1d191b4ced839798dd5583" ON "review_round" ("uuid")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9c166047289d300ad4e5fb8d5c" ON "review_round" ("task_lifecycle_step_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "review_round" ADD CONSTRAINT "FK_9c166047289d300ad4e5fb8d5c9" FOREIGN KEY ("task_lifecycle_step_id") REFERENCES "task_lifecycle_step"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "review_round" ADD CONSTRAINT "FK_3742307ae4343d4e87b01151133" FOREIGN KEY ("reviewer_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }
}
