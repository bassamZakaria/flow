import { useMemo } from 'react';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import { LifecycleStepKey, PhaseType } from '@/core/types/domain';
import { useReviewRounds } from '@/core/hooks/use-review-rounds';
import { useResetLastReviewRound } from '@/core/hooks/use-lifecycle';
import { Skeleton } from '../shared/skeleton';

interface Props {
  taskUuid: string;
  /**
   * If provided, only rounds belonging to this phase are counted. DESIGN_REVIEW
   * rounds live in DESIGN, PR_REVIEW rounds live in DEVELOPMENT.
   */
  phaseType?: PhaseType;
}

const PHASE_STEP_KEYS: Record<PhaseType, LifecycleStepKey[]> = {
  [PhaseType.Design]: [LifecycleStepKey.DesignReview],
  [PhaseType.Development]: [LifecycleStepKey.PrReview],
  [PhaseType.Demo]: [],
  [PhaseType.Done]: [],
};

export function ReviewRoundsSection({ taskUuid, phaseType }: Props) {
  const { data: rounds, isLoading } = useReviewRounds(taskUuid);
  const reset = useResetLastReviewRound();

  const allowedKeys = phaseType ? PHASE_STEP_KEYS[phaseType] : null;
  const count = useMemo(() => {
    const all = rounds ?? [];
    if (!allowedKeys) return all.length;
    return all.filter((r) => {
      const key = r.lifecycleStep?.stepKey;
      return key ? (allowedKeys as string[]).includes(key) : false;
    }).length;
  }, [rounds, allowedKeys]);

  if (allowedKeys && allowedKeys.length === 0) return null;
  if (!isLoading && count < 2) return null;

  function handleReset() {
    if (!window.confirm('Delete the most recent review round? This cannot be undone.')) return;
    reset.mutate({ taskUuid });
  }

  return (
    <div
      data-cy="review-rounds-section"
      className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400"
    >
      <ShieldCheck size={12} className="shrink-0" />
      <span>Review Rounds</span>
      {isLoading ? (
        <Skeleton className="h-4 w-6" />
      ) : (
        <>
          <span
            data-cy="review-rounds-count"
            className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:bg-slate-600 dark:text-slate-300"
          >
            {count}
          </span>
          <button
            type="button"
            data-cy="review-rounds-reset"
            onClick={handleReset}
            disabled={reset.isPending}
            className="ml-auto inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium normal-case text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            title="Undo the most recent review round"
          >
            <RotateCcw size={11} />
            {reset.isPending ? 'Resetting…' : 'Reset last round'}
          </button>
        </>
      )}
    </div>
  );
}
