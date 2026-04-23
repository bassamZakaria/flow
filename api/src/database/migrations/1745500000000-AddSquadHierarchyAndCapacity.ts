import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds squad hierarchy (parent_id) and per-member capacity_percent.
 * Idempotent — safe to re-run against partially-applied databases.
 */
export class AddSquadHierarchyAndCapacity1745500000000 implements MigrationInterface {
  name = 'AddSquadHierarchyAndCapacity1745500000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    const squadCol = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'squad' AND column_name = 'parent_id'`,
    );
    if (!squadCol || squadCol.length === 0) {
      await queryRunner.query(
        `ALTER TABLE squad ADD COLUMN parent_id INT NULL REFERENCES squad(id) ON DELETE SET NULL`,
      );
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS idx_squad_parent_id ON squad(parent_id)`);
    }

    const memberCol = await queryRunner.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'squad_member' AND column_name = 'capacity_percent'`,
    );
    if (!memberCol || memberCol.length === 0) {
      await queryRunner.query(
        `ALTER TABLE squad_member ADD COLUMN capacity_percent INT NOT NULL DEFAULT 100`,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE squad_member DROP COLUMN IF EXISTS capacity_percent`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_squad_parent_id`);
    await queryRunner.query(`ALTER TABLE squad DROP COLUMN IF EXISTS parent_id`);
  }
}
