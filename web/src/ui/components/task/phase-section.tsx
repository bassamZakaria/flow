import { useState } from 'react';
import { ChevronDown, ChevronRight, Pencil, RotateCcw } from 'lucide-react';
import clsx from 'clsx';
import { GroupedPhase, LifecycleStepKey, PhaseType, TaskLifecycleStep } from '@/core/types/domain';
import { Button } from '@/ui/primitives/button';
import { Badge } from '../../primitives/badge';
import { useSetCurrentDevAttempt } from '@/core/hooks/use-lifecycle';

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
  const [editingAttempt, setEditingAttempt] = useState(false);
  const [draft, setDraft] = useState('');
  const setAttempt = useSetCurrentDevAttempt();

  const doneCount = phase.steps.filter(
    (s) => s.status === 'DONE' || s.status === 'SKIPPED',
  ).length;

  const showAttemptBadge = phase.currentAttempt > 1;
  const canEditAttempt = phase.phaseType === PhaseType.Development && phase.currentAttempt > 1;

  function startEditAttempt(e: React.MouseEvent) {
    e.stopPropagation();
    setDraft(String(phase.currentAttempt));
    setEditingAttempt(true);
  }

  function commitAttempt() {
    const parsed = parseInt(draft, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > phase.currentAttempt) {
      setEditingAttempt(false);
      return;
    }
    if (parsed === phase.currentAttempt) {
      setEditingAttempt(false);
      return;
    }
    const lost = phase.currentAttempt - parsed;
    if (!window.confirm(`Override attempt to #${parsed}? This discards ${lost} attempt(s) of work and cannot be undone.`)) {
      setEditingAttempt(false);
      return;
    }
    setAttempt.mutate({ taskUuid, attempt: parsed }, { onSettled: () => setEditingAttempt(false) });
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
        {showAttemptBadge && !editingAttempt && (
          <span
            {...(canEditAttempt
              ? {
                  role: 'button',
                  tabIndex: 0,
                  onClick: startEditAttempt,
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      startEditAttempt(e as unknown as React.MouseEvent);
                    }
                  },
                  title: 'Click to override attempt number',
                }
              : {})}
            className={clsx(
              'group inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
              canEditAttempt && 'cursor-pointer hover:bg-amber-200 dark:hover:bg-amber-900/50',
            )}
            data-cy="phase-attempt-badge"
          >
            Attempt #{phase.currentAttempt}
            {canEditAttempt && (
              <Pencil size={10} className="opacity-0 transition-opacity group-hover:opacity-60" />
            )}
          </span>
        )}
        {editingAttempt && (
          <input
            type="number"
            data-cy="phase-attempt-input"
            min={1}
            max={phase.currentAttempt}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            onBlur={commitAttempt}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') commitAttempt();
              if (e.key === 'Escape') setEditingAttempt(false);
            }}
            disabled={setAttempt.isPending}
            autoFocus
            className="h-6 w-16 rounded border border-amber-300 bg-white px-1.5 text-xs font-medium text-amber-700 focus:border-amber-400 focus:outline-none dark:border-amber-700 dark:bg-slate-700 dark:text-amber-300"
            aria-label="Override attempt number"
          />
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
