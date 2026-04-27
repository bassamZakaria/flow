import { MigrationInterface, QueryRunner } from "typeorm";

export class AdjustPhaseAttemptForWorkflowSteps1777285711120 implements MigrationInterface {
    name = 'AdjustPhaseAttemptForWorkflowSteps1777285711120'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "phase_attempt" DROP CONSTRAINT "UQ_48db734842491a5f10ce6618a3f"`);
        await queryRunner.query(`ALTER TABLE "phase_attempt" DROP COLUMN "phase_type"`);
        await queryRunner.query(`ALTER TABLE "phase_attempt" DROP COLUMN "bounced_from_step"`);
        await queryRunner.query(`ALTER TABLE "phase_attempt" ADD "bounced_from_step_id" integer`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "phase_attempt" DROP COLUMN "bounced_from_step_id"`);
        await queryRunner.query(`ALTER TABLE "phase_attempt" ADD "bounced_from_step" character varying(40)`);
        await queryRunner.query(`ALTER TABLE "phase_attempt" ADD "phase_type" character varying(16) NOT NULL`);
        await queryRunner.query(`ALTER TABLE "phase_attempt" ADD CONSTRAINT "UQ_48db734842491a5f10ce6618a3f" UNIQUE ("task_id", "phase_type", "attempt_number")`);
    }

}
