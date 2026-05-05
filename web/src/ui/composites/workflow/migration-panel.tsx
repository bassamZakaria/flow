import { Fragment, type ReactNode } from 'react';
import type { WorkflowStep, WorkflowMigrationFailure } from '@/core/types/workflow';
import { Icon } from '@/ui/atoms';
import { Button } from '@/ui/primitives/button';
import { Callout } from '@/ui/primitives/callout';
import { Tooltip } from '@/ui/primitives/tooltip';
import { MapRemovedSteps } from './map-removed-steps';

export interface MigrationPanelTaskRow {
  taskUuid: string;
  taskTitle: string;
  selected: boolean;
  onToggleSelected: () => void;
  keptCount: number;
  renamedCount: number;
  addedCount: number;
  removedCount: number;
}

export interface MigrationPanelProjectRow {
  projectUuid: string;
  projectName: string;
  taskCount: number;
  needsMappingCount: number;
}

interface MigrationPanelProps {
  variant: 'task' | 'project' | 'workflow';
  sourceVersionLabel?: string;
  targetVersionLabel?: string;

  added: WorkflowStep[];
  removed: WorkflowStep[];
  renamed: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  kept: Array<{ from: WorkflowStep; to: WorkflowStep }>;

  removedWithUsage: Array<{ step: WorkflowStep; taskCount: number }>;
  targetSteps: WorkflowStep[];
  mapping: Record<string, string>;
  onMappingChange: (next: Record<string, string>) => void;

  totalTasks?: number;
  autoMigratable?: number;
  needsMapping?: number;

  tasks?: MigrationPanelTaskRow[];
  projects?: MigrationPanelProjectRow[];

  failures?: WorkflowMigrationFailure[];
  onRetryFailed?: () => void;
  retryFailedDisabled?: boolean;
}

/**
 * Shared body for all three migration entry points (task / project / workflow).
 *
 * The panel is fully controlled — `mapping` and `onMappingChange` are owned by
 * the wrapper dialog. This is deliberate: lifting the `defaultMapping` init
 * effect into the panel would mean the mapping silently resets on every
 * background refetch from React Query, overwriting picker rows the user has
 * already touched. The wrappers keep their `initialised` guards.
 */
export function MigrationPanel(props: MigrationPanelProps) {
  const {
    variant,
    sourceVersionLabel,
    targetVersionLabel,
    added,
    removed,
    renamed,
    kept,
    removedWithUsage,
    targetSteps,
    mapping,
    onMappingChange,
    totalTasks,
    autoMigratable,
    needsMapping,
    tasks,
    projects,
    failures,
    onRetryFailed,
    retryFailedDisabled,
  } = props;

  const showStats = variant !== 'task' && totalTasks !== undefined;

  return (
    <div className="space-y-4 text-sm">
      {showStats && (
        <div className="grid grid-cols-3 gap-2 min-w-0">
          <Stat label="In-flight tasks" value={totalTasks ?? 0} tone="text-slate-700 dark:text-slate-200" />
          <Stat
            label="Auto-migratable"
            value={autoMigratable ?? 0}
            tone="text-emerald-700 dark:text-emerald-300"
          />
          <Stat
            label="Need mapping"
            value={needsMapping ?? 0}
            tone={
              (needsMapping ?? 0) > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-slate-500 dark:text-slate-400'
            }
          />
        </div>
      )}

      <DiffTable
        sourceLabel={sourceVersionLabel}
        targetLabel={targetVersionLabel}
        added={added}
        removed={removed}
        renamed={renamed}
        kept={kept}
      />

      {removedWithUsage.length > 0 && (
        <MapRemovedSteps
          removedWithUsage={removedWithUsage}
          targetSteps={targetSteps}
          value={mapping}
          onChange={onMappingChange}
          rowSuffix={(row) => (
            <Tooltip
              label={`Default: closest surviving step at or before position ${row.step.position + 1}.`}
            >
              <button
                type="button"
                aria-label="Why this default?"
                className="shrink-0 rounded-full p-0.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <Icon name="HelpCircle" size="sm" />
              </button>
            </Tooltip>
          )}
        />
      )}

      {tasks && tasks.length > 0 && (
        <TasksRegion tasks={tasks} />
      )}

      {projects && projects.length > 0 && (
        <ProjectsRegion projects={projects} />
      )}

      {failures && failures.length > 0 && (
        <FailuresRegion
          failures={failures}
          onRetry={onRetryFailed}
          retryDisabled={retryFailedDisabled}
        />
      )}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900">
      <div className={`text-lg font-semibold ${tone}`}>{value}</div>
      <div className="text-2xs uppercase tracking-wide text-slate-500 dark:text-slate-400 truncate">
        {label}
      </div>
    </div>
  );
}

interface DiffTableProps {
  sourceLabel?: string;
  targetLabel?: string;
  added: WorkflowStep[];
  removed: WorkflowStep[];
  renamed: Array<{ from: WorkflowStep; to: WorkflowStep }>;
  kept: Array<{ from: WorkflowStep; to: WorkflowStep }>;
}

/**
 * Two-column "v<old> → v<new>" diff. The visual hierarchy is intentionally
 * calm: kept rows are plain slate, renamed rows show the old name struck
 * through next to the new name in amber, removed rows live in the left column
 * with a faint red left-border, added rows in the right column with a faint
 * green left-border. No color zoo.
 */
function DiffTable({ sourceLabel, targetLabel, added, removed, renamed, kept }: DiffTableProps) {
  if (kept.length + renamed.length + added.length + removed.length === 0) {
    return null;
  }

  type Row =
    | { kind: 'kept'; from: WorkflowStep; to: WorkflowStep }
    | { kind: 'renamed'; from: WorkflowStep; to: WorkflowStep }
    | { kind: 'removed'; step: WorkflowStep }
    | { kind: 'added'; step: WorkflowStep };

  const rows: Row[] = [
    ...kept.map((k): Row => ({ kind: 'kept', from: k.from, to: k.to })),
    ...renamed.map((r): Row => ({ kind: 'renamed', from: r.from, to: r.to })),
    ...removed.map((s): Row => ({ kind: 'removed', step: s })),
    ...added.map((s): Row => ({ kind: 'added', step: s })),
  ];

  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 dark:border-slate-700">
      <table className="w-full min-w-[420px] table-fixed text-sm">
        <thead>
          <tr className="bg-slate-50 dark:bg-slate-800/40">
            <th className="w-1/2 px-3 py-2 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {sourceLabel ?? 'Current'}
            </th>
            <th className="w-1/2 px-3 py-2 text-left text-2xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {targetLabel ?? 'New'}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row, i) => (
            <Fragment key={`${row.kind}-${i}`}>
              <DiffRow row={row} />
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DiffRow({ row }: { row:
  | { kind: 'kept'; from: WorkflowStep; to: WorkflowStep }
  | { kind: 'renamed'; from: WorkflowStep; to: WorkflowStep }
  | { kind: 'removed'; step: WorkflowStep }
  | { kind: 'added'; step: WorkflowStep };
}) {
  if (row.kind === 'kept') {
    return (
      <tr>
        <DiffCell>{row.from.name}</DiffCell>
        <DiffCell>{row.to.name}</DiffCell>
      </tr>
    );
  }
  if (row.kind === 'renamed') {
    return (
      <tr>
        <DiffCell>
          <span className="line-through text-slate-500 dark:text-slate-400">{row.from.name}</span>
        </DiffCell>
        <DiffCell>
          <span className="text-amber-700 dark:text-amber-300">{row.to.name}</span>
        </DiffCell>
      </tr>
    );
  }
  if (row.kind === 'removed') {
    return (
      <tr>
        <td className="border-l-2 border-rose-300 bg-rose-50/50 px-3 py-1.5 dark:border-rose-500/40 dark:bg-rose-500/5">
          <span className="block truncate text-rose-700 dark:text-rose-300">{row.step.name}</span>
          <span className="text-2xs text-rose-600/70 dark:text-rose-300/70">Removed</span>
        </td>
        <td className="px-3 py-1.5 text-2xs text-slate-400 dark:text-slate-500">—</td>
      </tr>
    );
  }
  return (
    <tr>
      <td className="px-3 py-1.5 text-2xs text-slate-400 dark:text-slate-500">—</td>
      <td className="border-l-2 border-emerald-300 bg-emerald-50/50 px-3 py-1.5 dark:border-emerald-500/40 dark:bg-emerald-500/5">
        <span className="block truncate text-emerald-700 dark:text-emerald-300">{row.step.name}</span>
        <span className="text-2xs text-emerald-600/70 dark:text-emerald-300/70">Added</span>
      </td>
    </tr>
  );
}

function DiffCell({ children }: { children: ReactNode }) {
  return (
    <td className="px-3 py-1.5">
      <span className="block truncate text-slate-700 dark:text-slate-200">{children}</span>
    </td>
  );
}

function TasksRegion({ tasks }: { tasks: MigrationPanelTaskRow[] }) {
  return (
    <div className="space-y-1.5">
      <h3 className="text-2xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Affected tasks ({tasks.length})
      </h3>
      <div className="max-h-[40vh] space-y-1.5 overflow-y-auto rounded-md border border-slate-200 p-2 dark:border-slate-700">
        {tasks.map((t) => (
          <label
            key={t.taskUuid}
            className="flex items-start gap-2 rounded border border-slate-200 p-2 dark:border-slate-700 cursor-pointer"
          >
            <input
              type="checkbox"
              checked={t.selected}
              onChange={t.onToggleSelected}
              className="mt-0.5 shrink-0"
              aria-label={`Include ${t.taskTitle} in migration`}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                {t.taskTitle}
              </p>
              <p className="text-2xs text-slate-500 dark:text-slate-400">
                {t.keptCount} kept · {t.renamedCount} renamed · {t.addedCount} added ·{' '}
                {t.removedCount} removed
              </p>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

function ProjectsRegion({ projects }: { projects: MigrationPanelProjectRow[] }) {
  return (
    <div className="space-y-1.5">
      <h3 className="text-2xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        Affected projects ({projects.length})
      </h3>
      <ul className="max-h-[40vh] space-y-1 overflow-y-auto rounded-md border border-slate-200 p-2 dark:border-slate-700">
        {projects.map((p) => (
          <li
            key={p.projectUuid}
            className="flex items-center justify-between gap-2 rounded border border-slate-200 px-2 py-1.5 text-xs dark:border-slate-700"
          >
            <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-200">
              {p.projectName}
            </span>
            <span className="shrink-0 whitespace-nowrap text-slate-500 dark:text-slate-400">
              {p.taskCount} task{p.taskCount === 1 ? '' : 's'}
              {p.needsMappingCount > 0 && (
                <span className="ml-2 text-amber-700 dark:text-amber-300">
                  · {p.needsMappingCount} need mapping
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function FailuresRegion({
  failures,
  onRetry,
  retryDisabled,
}: {
  failures: WorkflowMigrationFailure[];
  onRetry?: () => void;
  retryDisabled?: boolean;
}) {
  return (
    <Callout
      tone="danger"
      icon="AlertTriangle"
      title={`${failures.length} project${failures.length === 1 ? '' : 's'} failed to migrate`}
    >
      <ul className="mt-1 space-y-0.5 text-xs">
        {failures.map((f) => (
          <li key={f.projectUuid} className="flex items-start gap-2">
            <span className="min-w-0 flex-1 truncate font-medium">{f.projectName}</span>
            <span className="min-w-0 flex-[2] truncate text-rose-700/80 dark:text-rose-300/80">
              {f.error}
            </span>
          </li>
        ))}
      </ul>
      {onRetry && (
        <div className="mt-2">
          <Button size="sm" variant="ghost" onClick={onRetry} disabled={retryDisabled}>
            Retry failed only
          </Button>
        </div>
      )}
    </Callout>
  );
}
