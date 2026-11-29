import { MigrationInterface, QueryRunner } from 'typeorm';

export class NormalizeWorkflowStepBehaviorKind1777639968088 implements MigrationInterface {
  name = 'NormalizeWorkflowStepBehaviorKind1777639968088';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "workflow_step"
         SET "behavior_kind" = CASE
           WHEN "behavior_kind" IN ('PENDING_GATE', 'REVIEW') THEN 'GATE'
           WHEN "behavior_kind" IN ('BOUNCE_CHECKPOINT', 'DWELL') THEN 'PLAIN'
           ELSE "behavior_kind"
         END
       WHERE "behavior_kind" NOT IN ('PLAIN', 'GATE', 'TERMINAL')
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // No-op: original values can't be reconstructed from collapsed values.
  }
}
