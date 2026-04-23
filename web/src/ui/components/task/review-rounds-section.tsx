import { useMemo } from 'react';
import { ShieldCheck } from 'lucide-react';
import { LifecycleStepKey, PhaseType } from '@/core/types/domain';
import { useReviewRounds } from '@/core/hooks/use-review-rounds';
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
  // Surface only once a cycle has happened (2+ rounds).
  if (!isLoading && count < 2) return null;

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
        <span
          data-cy="review-rounds-count"
          className="rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-slate-600 dark:bg-slate-600 dark:text-slate-300"
        >
          {count}
        </span>
      )}
    </div>
  );
}
