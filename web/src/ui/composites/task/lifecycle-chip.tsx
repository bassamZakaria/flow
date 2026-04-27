import { Badge } from '../../primitives/badge';

interface Props {
  phaseName: string;
  phaseTone?: string;
  stepName?: string | null;
  attemptNumber?: number;
  size?: 'sm' | 'md';
  className?: string;
}

const DEFAULT_PHASE_TONE = 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400';

export function LifecycleChip({ phaseName, phaseTone = DEFAULT_PHASE_TONE, stepName, attemptNumber, size = 'sm', className }: Props) {
  const showAttempt = attemptNumber !== undefined && attemptNumber > 1;

  return (
    <span
      className={`inline-flex min-w-0 items-center gap-1 ${className ?? ''}`}
      data-cy="lifecycle-chip"
    >
      <Badge tone={phaseTone} className="shrink-0">
        {phaseName}
      </Badge>
      {stepName && (
        <>
          <span className="shrink-0 text-[11px] text-slate-400 dark:text-slate-500">·</span>
          <span
            className={`min-w-0 truncate ${size === 'sm' ? 'text-[11px]' : 'text-xs'} text-slate-600 dark:text-slate-300`}
            title={stepName}
          >
            {stepName}
          </span>
        </>
      )}
      {showAttempt && (
        <Badge
          tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
          className="shrink-0"
        >
          #{attemptNumber}
        </Badge>
      )}
    </span>
  );
}
