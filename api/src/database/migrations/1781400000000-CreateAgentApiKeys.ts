import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateAgentApiKeys1781400000000 implements MigrationInterface {
  name = 'CreateAgentApiKeys1781400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "is_agent" boolean NOT NULL DEFAULT false`);
    await queryRunner.query(`
      CREATE TABLE "api_key" (
        "id" SERIAL NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        "uuid" character varying(36) NOT NULL,
        "user_id" integer NOT NULL,
        "workspace_id" integer NOT NULL,
        "name" character varying(100) NOT NULL,
        "key_hash" character varying(64) NOT NULL,
        "last_used_at" TIMESTAMP,
        "revoked_at" TIMESTAMP,
        CONSTRAINT "PK_api_key" PRIMARY KEY ("id"),
        CONSTRAINT "FK_api_key_user" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_api_key_workspace" FOREIGN KEY ("workspace_id") REFERENCES "workspace"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_api_key_uuid" ON "api_key" ("uuid")`);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_api_key_key_hash" ON "api_key" ("key_hash")`);
    await queryRunner.query(`CREATE INDEX "IDX_api_key_user_id" ON "api_key" ("user_id")`);
    await queryRunner.query(`CREATE INDEX "IDX_api_key_workspace_id" ON "api_key" ("workspace_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "api_key"`);
    await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "is_agent"`);
  }
}
