import { LifecycleStepKey, PhaseType } from '@/core/types/domain';
import { Badge } from '../../primitives/badge';
import { LIFECYCLE_STEP_LABELS, PHASE_CHIP_TONE, PHASE_LABELS } from './lifecycle-labels';

interface Props {
  phase: PhaseType;
  step?: { stepKey: LifecycleStepKey; attemptNumber: number } | null;
  size?: 'sm' | 'md';
  className?: string;
}

export function LifecycleChip({ phase, step, size = 'sm', className }: Props) {
  const stepLabel = step ? LIFECYCLE_STEP_LABELS[step.stepKey] : null;
  const showAttempt = step && step.attemptNumber > 1;

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1 ${className ?? ''}`}
      data-cy="lifecycle-chip"
    >
      <Badge tone={PHASE_CHIP_TONE[phase]} className="shrink-0">
        {PHASE_LABELS[phase]}
      </Badge>
      {stepLabel && (
        <>
          <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">·</span>
          <span
            className={`min-w-0 truncate ${size === 'sm' ? 'text-[11px]' : 'text-xs'} text-slate-600 dark:text-slate-300`}
            title={stepLabel}
          >
            {stepLabel}
          </span>
        </>
      )}
      {showAttempt && (
        <Badge
          tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
          className="shrink-0"
        >
          #{step!.attemptNumber}
        </Badge>
      )}
    </span>
  );
}
