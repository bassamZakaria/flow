# Flow API — Runbook

This file collects symptom → likely-cause → fix steps for production
incidents. New features that introduce schedulers, periodic jobs, or
critical paths add a section here in their initial PR.

## Focus / Daily planner

The `/focus` surface (formerly `/today`, redirected for one release window)
is backed by:

- Tables: `daily_plan`, `daily_plan_item`, `daily_plan_revision`.
- Schedulers (`api/src/apps/daily-planner/daily-planner.scheduler.ts`):
  - **05:00 weekdays** — `seedDailyPlans` creates today's empty `daily_plan`
    rows for active members. Idempotent on `(user_id, plan_date)`.
    `pg_advisory_lock` keyed on `'seed:<UTC bucket date>'`.
  - **20:00 weekdays** — `rollupActualMinutes` updates `actual_minutes` and
    `eta_accuracy_pct` per plan from `time_entry`. Per-user transaction;
    partial failure leaves a known-clean tail. Same advisory-lock pattern.

### Symptom: members report empty `/focus` page in the morning

Most likely cause: 05:00 cron didn't fire (api restart at 04:58, advisory
lock stuck after a crash, or scaled to >1 replica without lock contention
working as expected).

Verification:

```sql
-- How many active users have a plan for today (in their TZ)?
SELECT COUNT(*) FROM "user" u
LEFT JOIN "daily_plan" dp
  ON dp.user_id = u.id
  AND dp.plan_date = CURRENT_DATE
WHERE u.is_active = true;
```

Fix:

- Re-run the seed manually (admin endpoint coming in a follow-up):

```sql
-- Manually seed any missing rows. Safe to re-run; UNIQUE (user_id, plan_date) absorbs dupes.
INSERT INTO "daily_plan" (uuid, user_id, workspace_id, plan_date, user_tz)
SELECT gen_random_uuid(), u.id, w.id, CURRENT_DATE, COALESCE(u.timezone, 'UTC')
FROM "user" u
JOIN "workspace" w ON w.owner_id = u.id
WHERE u.is_active = true
ON CONFLICT (user_id, plan_date) DO NOTHING;
```

### Symptom: `actual_minutes` is NULL for plans late in the day

Most likely cause: 20:00 rollup partial completion (api crash mid-loop) or
scheduler skipped due to advisory-lock contention.

Verification:

```sql
SELECT COUNT(*) FROM "daily_plan"
WHERE plan_date = CURRENT_DATE AND actual_minutes IS NULL;
```

Fix: Until the admin endpoint ships, the rollup is recomputed automatically
on the next 20:00 tick; or you can recompute one user manually by
`UPDATE`ing `actual_minutes = (SELECT SUM(duration_minutes) FROM time_entry …)`.
Idempotent — recompute is deterministic.

### Symptom: half-committed plan (committed_at set, zero items)

Most likely cause: api restart mid-commit. `commit()` is wrapped in a
single transaction so this should not occur after the v1 migration;
flag in observability if it does.

```sql
-- Find half-committed plans
SELECT dp.uuid, dp.user_id, dp.plan_date, COUNT(dpi.id) AS items
FROM "daily_plan" dp
LEFT JOIN "daily_plan_item" dpi ON dpi.plan_id = dp.id
WHERE dp.committed_at IS NOT NULL
GROUP BY dp.id
HAVING COUNT(dpi.id) = 0;
```

Fix:

```sql
UPDATE "daily_plan" SET committed_at = NULL WHERE id = $1;
-- User can then re-commit via the UI.
```

### Symptom: duplicate revision rows within seconds

Most likely cause: scheduler advisory-lock not held — likely api scaled to
>1 replica without the guard active.

Action: roll api back to 1 replica until verified, then investigate the
lock state with `SELECT * FROM pg_locks WHERE locktype = 'advisory'`.

### Hard blockers — do NOT bypass

- Multi-replica deploy of api is **blocked** until the advisory-lock guard
  is verified end-to-end. The 05:00/20:00 jobs fire on every replica
  independently and will double every metric without it.
- Plan commit must remain inside a single transaction. Partial commits
  break plan-vs-actual reporting silently.
