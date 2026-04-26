#!/usr/bin/env node
/**
 * Stress-test seeder: add N tasks to a project with varied data.
 * Usage: node api/scripts/stress-seed-tasks.cjs [projectId] [count]
 *   defaults: projectId=2 (PLAT), count=2000
 *
 * Re-runnable: each run appends `count` more tasks (task_number continues).
 * Tags inserted tasks with title prefix [STRESS] so they can be cleaned.
 */
const path = require('path');
const Database = require(path.join(__dirname, '..', '..', 'node_modules', 'sqlite3')).Database;
const { randomUUID } = require('crypto');

const DB_PATH = path.join(__dirname, '..', 'data', 'flow.sqlite');
const projectId = parseInt(process.argv[2] || '2', 10);
const count = parseInt(process.argv[3] || '2000', 10);

const TYPES = ['TASK', 'BUG', 'EPIC', 'STORY', 'CHORE'];
const STATUSES = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'];
const LIFECYCLES = [null, 'DESIGN', 'DEVELOPMENT', 'PR_REVIEW', 'DEPLOYED', 'DEMO'];
const PHASES = ['DESIGN', 'DEVELOPMENT', 'DEMO', 'DONE'];
const PRIORITIES = ['URGENT', 'HIGH', 'MEDIUM', 'LOW', 'NONE'];

const ADJECTIVES = ['Refactor', 'Implement', 'Fix', 'Add', 'Build', 'Optimize', 'Migrate', 'Create', 'Update', 'Remove', 'Investigate', 'Document', 'Audit', 'Improve', 'Stabilize'];
const NOUNS = ['authentication', 'caching layer', 'rate limiter', 'webhook handler', 'background worker', 'image pipeline', 'search index', 'data migration', 'feature flag system', 'observability stack', 'permissions model', 'invoice generator', 'CSV exporter', 'realtime channel', 'role assignment', 'quota tracker', 'reset flow', 'onboarding wizard', 'mobile gesture', 'accessibility audit'];
const SUFFIXES = ['for the platform team', 'before the next release', '— urgent', 'with retries', 'across services', 'in production', 'for high-traffic users', 'using the new SDK', 'to support i18n', 'with telemetry', '', '', ''];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function maybe(p, val) { return Math.random() < p ? val : null; }

function makeTitle(i) {
  const base = `${pick(ADJECTIVES)} ${pick(NOUNS)} ${pick(SUFFIXES)}`.trim();
  // Mix in some long titles to stress overflow
  if (i % 17 === 0) {
    return `[STRESS] ${base} — and also handle the related downstream consequences across the broader platform integration surface area`;
  }
  return `[STRESS] ${base}`;
}

const now = Date.now();
function randomDate(daysAheadMin, daysAheadMax) {
  const d = daysAheadMin + Math.random() * (daysAheadMax - daysAheadMin);
  return new Date(now + d * 86400_000).toISOString();
}

const db = new Database(DB_PATH, (err) => {
  if (err) { console.error(err); process.exit(1); }
});

db.serialize(() => {
  db.all(`SELECT id FROM "user"`, (err, users) => {
    if (err) { console.error(err); process.exit(1); }
    const userIds = users.map((u) => u.id);

    db.get(`SELECT MAX(task_number) AS m FROM task WHERE project_id = ?`, [projectId], (err, row) => {
      if (err) { console.error(err); process.exit(1); }
      const startNum = (row.m || 0) + 1;
      console.log(`Inserting ${count} stress tasks into project ${projectId}, starting at #${startNum}…`);

      const stmt = db.prepare(`
        INSERT INTO task (
          uuid, project_id, task_number, title, description, type,
          overall_status, lifecycle_status, current_phase, priority,
          assignee_id, creator_id, due_date, start_date,
          estimated_total_minutes, position, parent_task_id, all_assignee_ids,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
      `);

      // First pass: top-level tasks. Track ids so a 2nd pass can add subtasks.
      const insertedIds = [];

      let pending = count;
      const finalize = () => {
        stmt.finalize(() => {
          // Second pass: nest ~15% of tasks under random parents
          const nestCount = Math.floor(count * 0.15);
          if (nestCount === 0 || insertedIds.length === 0) {
            db.close();
            console.log('Done.');
            return;
          }
          db.run(`UPDATE task SET parent_task_id = (
              SELECT id FROM task WHERE project_id = ? AND id != task.id
              ORDER BY random() LIMIT 1
            ) WHERE id IN (
              SELECT id FROM task WHERE project_id = ? AND title LIKE '[STRESS]%'
              ORDER BY random() LIMIT ?
            )`, [projectId, projectId, nestCount], (err) => {
            if (err) console.error('nest err', err);
            db.close();
            console.log(`Done. Nested ~${nestCount} tasks.`);
          });
        });
      };

      for (let i = 0; i < count; i++) {
        const taskNum = startNum + i;
        const uuid = randomUUID();
        const title = makeTitle(i);
        const description = i % 5 === 0 ? `Auto-generated stress task ${i}` : null;
        const type = pick(TYPES);
        const status = pick(STATUSES);
        const lifecycle = pick(LIFECYCLES);
        const phase = pick(PHASES);
        const priority = pick(PRIORITIES);
        const assignee = maybe(0.7, pick(userIds));
        const creator = pick(userIds);
        const dueDate = maybe(0.6, randomDate(-10, 60));
        const startDate = maybe(0.4, randomDate(-30, 0));
        const estimate = maybe(0.5, Math.floor(Math.random() * 480) * 5) || 0;
        const position = (taskNum) * 1000 + Math.floor(Math.random() * 100);
        const allAssignees = assignee ? JSON.stringify([assignee]) : null;

        stmt.run(
          uuid, projectId, taskNum, title, description, type,
          status, lifecycle, phase, priority,
          assignee, creator, dueDate, startDate,
          estimate, position, null, allAssignees,
          function (err) {
            if (err) console.error(err);
            else insertedIds.push(this.lastID);
            if (--pending === 0) finalize();
          }
        );
      }
    });
  });
});
