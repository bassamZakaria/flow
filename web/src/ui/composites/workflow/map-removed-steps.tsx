import type { ReactNode } from 'react';
import type { WorkflowStep } from '@/core/types/workflow';
import { Select } from '@/ui/primitives/input';

interface RemovedUsage {
  step: WorkflowStep;
  taskCount: number;
}

interface Props {
  removedWithUsage: RemovedUsage[];
  targetSteps: WorkflowStep[];
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  /** Optional render-prop appended to each row, after the destination select. */
  rowSuffix?: (row: RemovedUsage) => ReactNode;
}

export function MapRemovedSteps({ removedWithUsage, targetSteps, value, onChange, rowSuffix }: Props) {
  if (removedWithUsage.length === 0) return null;

  function setRow(removedUuid: string, destUuid: string) {
    onChange({ ...value, [removedUuid]: destUuid });
  }

  function applyToAll(destUuid: string) {
    if (!destUuid) return;
    const next: Record<string, string> = {};
    for (const r of removedWithUsage) next[r.step.uuid] = destUuid;
    onChange(next);
  }

  return (
    <div className="space-y-3 rounded-md border border-amber-200 bg-amber-50 p-3 dark:border-amber-800/40 dark:bg-amber-900/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">
          Map removed steps
        </h3>
        <label className="flex items-center gap-2">
          <span className="text-2xs text-amber-800/80 dark:text-amber-300/80 whitespace-nowrap">
            Apply to all:
          </span>
          <Select
            aria-label="Apply destination to all removed steps"
            value=""
            onChange={(e) => applyToAll(e.target.value)}
            className="min-w-[160px] shrink-0"
          >
            <option value="" disabled>
              Pick…
            </option>
            {targetSteps.map((s) => (
              <option key={s.uuid} value={s.uuid}>
                {s.name}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="space-y-2">
        {removedWithUsage.map((r) => (
          <div
            key={r.step.uuid}
            className="flex flex-wrap items-center gap-2 rounded border border-amber-200 bg-white p-2 dark:border-amber-800/40 dark:bg-slate-900"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                {r.step.name}
              </p>
              <p className="text-2xs text-slate-500 dark:text-slate-400">
                {r.taskCount} task{r.taskCount === 1 ? '' : 's'} on this step
              </p>
            </div>
            <Select
              aria-label={`Destination for ${r.step.name}`}
              value={value[r.step.uuid] ?? ''}
              onChange={(e) => setRow(r.step.uuid, e.target.value)}
              className="min-w-[180px] shrink-0"
            >
              <option value="" disabled>
                Choose destination…
              </option>
              {targetSteps.map((s) => (
                <option key={s.uuid} value={s.uuid}>
                  {s.name}
                </option>
              ))}
            </Select>
            {rowSuffix?.(r)}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Pre-fill: for each removed step, pick the surviving step closest to (and ≤) its position; else lowest. */
export function defaultMapping(
  removedWithUsage: RemovedUsage[],
  targetSteps: WorkflowStep[],
): Record<string, string> {
  if (targetSteps.length === 0) return {};
  const sorted = [...targetSteps].sort((a, b) => a.position - b.position);
  const out: Record<string, string> = {};
  for (const r of removedWithUsage) {
    let pick = sorted[0];
    for (const t of sorted) {
      if (t.position <= r.step.position) pick = t;
      else break;
    }
    out[r.step.uuid] = pick.uuid;
  }
  return out;
}
