import { MigrationInterface, QueryRunner } from "typeorm";

export class DropWorkflowStepRoleAndDuration1777369637299 implements MigrationInterface {
    name = 'DropWorkflowStepRoleAndDuration1777369637299'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workflow_step" DROP COLUMN "default_estimated_minutes"`);
        await queryRunner.query(`ALTER TABLE "workflow_step" DROP COLUMN "default_assignee_role"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "workflow_step" ADD "default_assignee_role" character varying(64)`);
        await queryRunner.query(`ALTER TABLE "workflow_step" ADD "default_estimated_minutes" integer`);
    }

}
