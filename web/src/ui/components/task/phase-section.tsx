import { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import clsx from 'clsx';
import { GroupedPhase, LifecycleStepKey, PhaseType, TaskLifecycleStep } from '@/core/types/domain';
import { Button } from '@/ui/primitives/button';
import { Badge } from '../shared/badge';
import { useResetCurrentAttempt } from '@/core/hooks/use-lifecycle';

const PHASE_LABELS: Record<PhaseType, string> = {
  [PhaseType.Design]: 'Design',
  [PhaseType.Development]: 'Development',
  [PhaseType.Demo]: 'Demo',
  [PhaseType.Done]: 'Done',
};

const PHASE_DOT_COLOR: Record<PhaseType, string> = {
  [PhaseType.Design]: 'bg-purple-500',
  [PhaseType.Development]: 'bg-blue-500',
  [PhaseType.Demo]: 'bg-amber-500',
  [PhaseType.Done]: 'bg-green-500',
};

const STATUS_TONE: Record<'PENDING' | 'ACTIVE' | 'COMPLETED', string> = {
  PENDING: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  ACTIVE: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  COMPLETED: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
};

interface Props {
  phase: GroupedPhase;
  taskUuid: string;
  isCurrentPhase: boolean;
  renderStep: (step: TaskLifecycleStep) => React.ReactNode;
  onBounceClick?: () => void;
  footer?: React.ReactNode;
}

export function PhaseSection({ phase, taskUuid, isCurrentPhase, renderStep, onBounceClick, footer }: Props) {
  const [expanded, setExpanded] = useState(isCurrentPhase);
  const resetAttempt = useResetCurrentAttempt();
  const doneCount = phase.steps.filter(
    (s) => s.status === 'DONE' || s.status === 'SKIPPED',
  ).length;

  const showAttemptBadge = phase.currentAttempt > 1;
  const canResetAttempt = phase.phaseType === PhaseType.Development && phase.currentAttempt > 1;

  function handleResetAttempt(e: React.MouseEvent) {
    e.stopPropagation();
    if (!window.confirm('Undo the last bounce and return to the Demo step? This discards any work in the current attempt.')) return;
    resetAttempt.mutate({ taskUuid });
  }
  const activeDemoStep = phase.steps.find(
    (s) => s.stepKey === LifecycleStepKey.Demo && s.status === 'ACTIVE',
  );

  return (
    <div
      data-cy={`phase-section-${phase.phaseType}`}
      className={clsx(
        'rounded-lg border bg-white shadow-sm dark:bg-slate-800',
        isCurrentPhase
          ? 'border-brand-200 dark:border-brand-800'
          : 'border-slate-200 dark:border-slate-700',
      )}
    >
      <button
        type="button"
        data-cy={`phase-toggle-${phase.phaseType}`}
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-700/30"
        aria-expanded={expanded}
      >
        {expanded ? (
          <ChevronDown size={14} className="shrink-0 text-slate-400" />
        ) : (
          <ChevronRight size={14} className="shrink-0 text-slate-400" />
        )}
        <span className={clsx('h-2.5 w-2.5 shrink-0 rounded-full', PHASE_DOT_COLOR[phase.phaseType])} aria-hidden />
        <span className="font-medium text-slate-900 dark:text-white">
          {PHASE_LABELS[phase.phaseType]}
        </span>
        <Badge tone={STATUS_TONE[phase.status]} className="text-xs">
          {phase.status}
        </Badge>
        {showAttemptBadge && (
          <Badge tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" className="text-xs">
            Attempt #{phase.currentAttempt}
          </Badge>
        )}
        {canResetAttempt && (
          <button
            type="button"
            data-cy="phase-reset-attempt"
            onClick={handleResetAttempt}
            disabled={resetAttempt.isPending}
            className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            title="Undo the last bounce"
          >
            <RotateCcw size={11} />
            {resetAttempt.isPending ? 'Resetting…' : 'Reset'}
          </button>
        )}
        <span className="ml-auto text-xs text-slate-500 dark:text-slate-400">
          {doneCount}/{phase.steps.length}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-slate-100 dark:border-slate-700/50">
          <ul className="space-y-1 p-2" role="list">
            {phase.steps.map((step) => (
              <li key={step.uuid}>{renderStep(step)}</li>
            ))}
          </ul>

          {phase.phaseType === PhaseType.Demo && activeDemoStep && onBounceClick && (
            <div className="border-t border-slate-100 px-3 py-2 dark:border-slate-700/50">
              <Button
                data-cy="bounce-from-demo-button"
                size="sm"
                variant="danger"
                onClick={onBounceClick}
              >
                <RotateCcw size={12} /> Send back to Dev
              </Button>
            </div>
          )}

          {footer && (
            <div className="border-t border-slate-100 px-3 py-2 dark:border-slate-700/50">
              {footer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
