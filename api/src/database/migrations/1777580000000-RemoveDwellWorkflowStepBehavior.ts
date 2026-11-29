import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Remove the `DWELL` workflow step behavior. It was a no-op in the
 * lifecycle engine (fell through with `PLAIN`) and never carried
 * runtime semantics. Idleness will be a derived signal computed from
 * `enteredAt` + activity, not a stored behavior kind.
 *
 * Any existing rows with `behavior_kind = 'DWELL'` collapse to `PLAIN`
 * — same runtime behavior they always had.
 */
export class RemoveDwellWorkflowStepBehavior1777580000000 implements MigrationInterface {
  name = 'RemoveDwellWorkflowStepBehavior1777580000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "workflow_step" SET "behavior_kind" = 'PLAIN' WHERE "behavior_kind" = 'DWELL'`,
    );
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Irreversible: there's no way to know which PLAIN steps were originally
    // DWELL after the up migration. No-op.
  }
}
