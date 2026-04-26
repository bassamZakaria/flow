import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Expand saved_view for Custom Views feature:
 *  - Add owner_id, view_type, visibility, is_pinned, position, updated_at
 *  - Rename filters -> config (wraps old JSON in the new envelope)
 *  - Backfill view_type = 'list', visibility = 'shared', is_pinned = true
 *  - For projects with zero saved views, insert one system default list view
 *
 * Postgres-targeted. Tests use synchronize=true on a fresh schema and do not run this.
 * Idempotent via IF (NOT) EXISTS guards.
 */
export class ExpandSavedViews1745100000000 implements MigrationInterface {
  name = 'ExpandSavedViews1745100000000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS owner_id INTEGER`);
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS view_type VARCHAR(16)`);
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS visibility VARCHAR(16)`);
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN`);
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS position INTEGER`);

    await q.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'fk_saved_view_owner'
        ) THEN
          ALTER TABLE saved_view
          ADD CONSTRAINT fk_saved_view_owner FOREIGN KEY (owner_id)
          REFERENCES "user"(id) ON DELETE SET NULL;
        END IF;
      END$$;
    `);

    await q.query(`UPDATE saved_view SET view_type = 'list' WHERE view_type IS NULL`);
    await q.query(`UPDATE saved_view SET visibility = 'shared' WHERE visibility IS NULL`);
    await q.query(`UPDATE saved_view SET is_pinned = TRUE WHERE is_pinned IS NULL`);
    await q.query(`UPDATE saved_view SET position = id WHERE position IS NULL`);

    const filtersCol = await q.query(`
      SELECT 1 FROM information_schema.columns
       WHERE table_name = 'saved_view' AND column_name = 'filters'
    `);
    if (filtersCol.length > 0) {
      await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS config TEXT`);
      await q.query(`
        UPDATE saved_view
        SET config = json_build_object(
          'filters', COALESCE(filters::jsonb, '{}'::jsonb),
          'sort', json_build_object('field', 'position', 'order', 'ASC'),
          'groupBy', ''
        )::text
        WHERE config IS NULL
      `);
      await q.query(`ALTER TABLE saved_view DROP COLUMN filters`);
    } else {
      await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS config TEXT`);
    }

    await q.query(`UPDATE saved_view SET config = '{"filters":{},"sort":{"field":"position","order":"ASC"},"groupBy":""}' WHERE config IS NULL`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN view_type SET NOT NULL`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN visibility SET NOT NULL`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN is_pinned SET NOT NULL`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN position SET NOT NULL`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN config SET NOT NULL`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN view_type SET DEFAULT 'list'`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN visibility SET DEFAULT 'shared'`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN is_pinned SET DEFAULT TRUE`);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN position SET DEFAULT 0`);

    await q.query(`ALTER TABLE saved_view ALTER COLUMN name TYPE VARCHAR(120)`);

    await q.query(`CREATE INDEX IF NOT EXISTS idx_saved_view_owner_id ON saved_view(owner_id)`);
    await q.query(`CREATE INDEX IF NOT EXISTS idx_saved_view_project_position ON saved_view(project_id, position)`);

    const createdByCol = await q.query(`
      SELECT 1 FROM information_schema.columns
       WHERE table_name = 'saved_view' AND column_name = 'created_by_id'
    `);
    if (createdByCol.length > 0) {
      await q.query(`
        UPDATE saved_view SET owner_id = created_by_id
        WHERE owner_id IS NULL AND created_by_id IS NOT NULL
      `);
      await q.query(`ALTER TABLE saved_view DROP COLUMN created_by_id`);
    }

    await q.query(`
      INSERT INTO saved_view
        (uuid, project_id, name, view_type, config, visibility, is_pinned, is_default, position, created_at, updated_at)
      SELECT
        gen_random_uuid()::text,
        p.id,
        'List',
        'list',
        '{"filters":{},"sort":{"field":"position","order":"ASC"},"groupBy":""}',
        'shared',
        TRUE,
        TRUE,
        0,
        CURRENT_TIMESTAMP,
        CURRENT_TIMESTAMP
      FROM project p
      WHERE NOT EXISTS (SELECT 1 FROM saved_view sv WHERE sv.project_id = p.id AND sv.deleted_at IS NULL)
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS filters TEXT`);
    await q.query(`
      UPDATE saved_view
      SET filters = COALESCE((config::jsonb->'filters')::text, '{}')
      WHERE filters IS NULL
    `);
    await q.query(`ALTER TABLE saved_view ALTER COLUMN filters SET NOT NULL`);
    await q.query(`ALTER TABLE saved_view DROP COLUMN IF EXISTS config`);
    await q.query(`ALTER TABLE saved_view DROP COLUMN IF EXISTS position`);
    await q.query(`ALTER TABLE saved_view DROP COLUMN IF EXISTS is_pinned`);
    await q.query(`ALTER TABLE saved_view DROP COLUMN IF EXISTS visibility`);
    await q.query(`ALTER TABLE saved_view DROP COLUMN IF EXISTS view_type`);
    await q.query(`ALTER TABLE saved_view DROP CONSTRAINT IF EXISTS fk_saved_view_owner`);
    await q.query(`ALTER TABLE saved_view DROP COLUMN IF EXISTS owner_id`);
    await q.query(`ALTER TABLE saved_view ADD COLUMN IF NOT EXISTS created_by_id INTEGER`);
  }
}
