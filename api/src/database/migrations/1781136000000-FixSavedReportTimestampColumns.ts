import { MigrationInterface, QueryRunner } from 'typeorm';

export class FixSavedReportTimestampColumns1781136000000 implements MigrationInterface {
  name = 'FixSavedReportTimestampColumns1781136000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'saved_report' AND column_name = 'createdAt'
                     AND table_schema = current_schema()) THEN
          ALTER TABLE "saved_report" RENAME COLUMN "createdAt" TO "created_at";
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'saved_report' AND column_name = 'updatedAt'
                     AND table_schema = current_schema()) THEN
          ALTER TABLE "saved_report" RENAME COLUMN "updatedAt" TO "updated_at";
        END IF;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'saved_report' AND column_name = 'created_at'
                     AND table_schema = current_schema()) THEN
          ALTER TABLE "saved_report" RENAME COLUMN "created_at" TO "createdAt";
        END IF;
        IF EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'saved_report' AND column_name = 'updated_at'
                     AND table_schema = current_schema()) THEN
          ALTER TABLE "saved_report" RENAME COLUMN "updated_at" TO "updatedAt";
        END IF;
      END $$;
    `);
  }
}
