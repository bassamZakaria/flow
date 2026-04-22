import { useState } from 'react';
import { ChevronDown, ChevronRight, RotateCcw } from 'lucide-react';
import clsx from 'clsx';
import { GroupedPhase, LifecycleStepKey, PhaseType, TaskLifecycleStep } from '@/core/types/domain';
import { Button } from '@/ui/primitives/button';
import { Badge } from '../shared/badge';
import { PreviousAttempts } from './previous-attempts';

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

export function PhaseSection({ phase, isCurrentPhase, renderStep, onBounceClick, footer }: Props) {
  const [expanded, setExpanded] = useState(isCurrentPhase);
  const doneCount = phase.steps.filter(
    (s) => s.status === 'DONE' || s.status === 'SKIPPED',
  ).length;

  const showAttemptBadge = phase.currentAttempt > 1;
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
        <Badge tone={STATUS_TONE[phase.status]} className="text-[10px]">
          {phase.status}
        </Badge>
        {showAttemptBadge && (
          <Badge tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" className="text-[10px]">
            Attempt #{phase.currentAttempt}
          </Badge>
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

          {phase.phaseType === PhaseType.Development && phase.previousAttempts && (
            <PreviousAttempts attempts={phase.previousAttempts} />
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
