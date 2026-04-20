import { useState } from 'react';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import { PreviousAttempt } from '@/core/types/domain';
import { formatDuration, humanizeStatus } from '@/core/utils/formatters';

interface Props {
  attempts: PreviousAttempt[];
}

export function PreviousAttempts({ attempts }: Props) {
  const [expanded, setExpanded] = useState(false);

  if (attempts.length === 0) return null;

  return (
    <div className="border-t border-slate-200 px-3 py-2 dark:border-slate-700">
      <button
        data-cy="previous-attempts-toggle"
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300"
      >
        {expanded ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
        <History size={12} />
        View {attempts.length} previous attempt{attempts.length === 1 ? '' : 's'}
      </button>
      {expanded && (
        <ul className="mt-2 space-y-3" role="list">
          {attempts.map((attempt) => (
            <li
              key={attempt.attemptNumber}
              data-cy={`previous-attempt-${attempt.attemptNumber}`}
              className="rounded-md border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-600 dark:bg-slate-800"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Attempt #{attempt.attemptNumber}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {formatDuration(attempt.totalTimeMinutes)}
                </span>
              </div>
              {attempt.bouncedFromStep && (
                <div className="mt-1 text-slate-600 dark:text-slate-400">
                  Bounced from {humanizeStatus(attempt.bouncedFromStep)}
                  {attempt.bouncedReason ? `: "${attempt.bouncedReason}"` : ''}
                </div>
              )}
              {attempt.completedAt && (
                <div className="mt-0.5 text-slate-500 dark:text-slate-500">
                  Closed {new Date(attempt.completedAt).toLocaleString()}
                </div>
              )}
              <ul className="mt-2 space-y-0.5 border-t border-slate-200 pt-1.5 dark:border-slate-700" role="list">
                {attempt.steps.map((s) => (
                  <li key={s.uuid} className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{humanizeStatus(s.stepKey)}</span>
                    <span className="font-mono">{s.status}</span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
