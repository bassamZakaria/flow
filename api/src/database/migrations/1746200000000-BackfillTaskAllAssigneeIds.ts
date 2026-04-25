import { MigrationInterface, QueryRunner } from 'typeorm';

const PENDING_STEP_KEYS = [
  'PENDING_DESIGN',
  'PENDING_DESIGN_REVIEW',
  'PENDING_FIX_DESIGN_COMMENTS',
  'PENDING_DEVELOPMENT',
  'PENDING_PR_REVIEW',
  'PENDING_FIX_REVIEW_COMMENTS',
  'PENDING_DEMO',
  'PENDING_DEPLOYMENT',
];

/**
 * Backfills task.all_assignee_ids and task.estimated_total_minutes from each
 * task's non-pending lifecycle steps. Mirrors the LifecycleAssigneeSyncService
 * runtime behavior for tasks that existed before the sync was wired into create
 * + step mutations.
 */
export class BackfillTaskAllAssigneeIds1746200000000 implements MigrationInterface {
  name = 'BackfillTaskAllAssigneeIds1746200000000';

  public async up(q: QueryRunner): Promise<void> {
    const pendingIn = PENDING_STEP_KEYS.map((k) => `'${k}'`).join(',');

    const rows = (await q.query(`
      SELECT s.task_id AS task_id,
             s.assignee_id AS assignee_id,
             s.estimated_minutes AS estimated_minutes
      FROM task_lifecycle_step s
      WHERE s.step_key NOT IN (${pendingIn})
    `)) as Array<{
      task_id: number;
      assignee_id: number | null;
      estimated_minutes: number | null;
    }>;

    interface Agg {
      assignees: Set<number>;
      estimateSum: number;
    }
    const byTask = new Map<number, Agg>();
    for (const r of rows) {
      let agg = byTask.get(r.task_id);
      if (!agg) {
        agg = { assignees: new Set<number>(), estimateSum: 0 };
        byTask.set(r.task_id, agg);
      }
      if (r.assignee_id != null) agg.assignees.add(r.assignee_id);
      agg.estimateSum += r.estimated_minutes ?? 0;
    }

    for (const [taskId, agg] of byTask) {
      const value =
        agg.assignees.size > 0 ? Array.from(agg.assignees).map(String).join(',') : null;
      await q.query(
        'UPDATE task SET all_assignee_ids = $1, estimated_total_minutes = $2 WHERE id = $3',
        [value, agg.estimateSum, taskId],
      );
    }
  }

  public async down(): Promise<void> {
    // Intentionally no-op: backfilled values are indistinguishable from values
    // populated by LifecycleAssigneeSyncService at runtime.
  }
}
