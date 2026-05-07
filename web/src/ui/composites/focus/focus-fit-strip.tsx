import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Icon } from '@/ui/atoms';
import { Card, ProgressBar } from '@/ui/primitives';

interface FocusFitStripProps {
  totalPlannedMinutes: number;
  workdayMinutes: number;
  // Wall-clock minutes already worked today (sum of actuals across plan items).
  actualMinutesSoFar: number;
  // ISO timestamp of "Start the day". Null before commit — strip then renders
  // the planning-only summary without a wall-clock projection.
  committedAt: string | null;
  // current totalPlannedMinutes - committedTotalPlannedMinutes. Null before
  // commit. When |delta| >= 15min we show a chip so a disrupted day is visible.
  plannedDeltaMinutes: number | null;
}

function fmtTime(d: Date): string {
  return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function fmtDuration(mins: number): string {
  const m = Math.max(0, Math.round(mins));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h && r) return `${h}h ${r}m`;
  if (h) return `${h}h`;
  return `${r}m`;
}

function fmtSignedDuration(mins: number): string {
  const sign = mins >= 0 ? '+' : '−';
  return `${sign}${fmtDuration(Math.abs(mins))}`;
}

const DELTA_THRESHOLD_MIN = 15;

/**
 * Sticky fit strip — projects when the day will end given how much wall-clock
 * has elapsed since "Start the day", not just logged actuals. The previous
 * version silently undercounted meeting time and showed a falsely-green strip.
 *
 * Per spec, we never use the word "late" — we say "over by Xh Ym".
 */
export function FocusFitStrip({
  totalPlannedMinutes,
  workdayMinutes,
  actualMinutesSoFar,
  committedAt,
  plannedDeltaMinutes,
}: FocusFitStripProps) {
  const [, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const committedAtMs = committedAt ? Date.parse(committedAt) : null;
  const elapsedSinceCommitMin =
    committedAtMs && Number.isFinite(committedAtMs)
      ? Math.max(0, Math.round((Date.now() - committedAtMs) / 60_000))
      : 0;

  const remainingPlannedMin = Math.max(0, totalPlannedMinutes - actualMinutesSoFar);
  const projectedFinishAt = new Date(Date.now() + remainingPlannedMin * 60_000);

  // Wall-clock-aware day cost: time already spent today + time still to spend.
  const projectedDayCostMin = elapsedSinceCommitMin + remainingPlannedMin;
  const overByMin = Math.max(0, projectedDayCostMin - workdayMinutes);
  const bufferMin = Math.max(0, workdayMinutes - projectedDayCostMin);
  const isOver = overByMin > 0;

  const dayProgressPct =
    workdayMinutes > 0 ? (elapsedSinceCommitMin / workdayMinutes) * 100 : 0;

  const showDelta =
    plannedDeltaMinutes != null && Math.abs(plannedDeltaMinutes) >= DELTA_THRESHOLD_MIN;

  if (!committedAt) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <Icon name="Clock" size="sm" aria-hidden />
          <span className="tabular-nums">
            {fmtDuration(totalPlannedMinutes)} planned / {fmtDuration(workdayMinutes)} day
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          Press play on a row to start the day
        </span>
      </Card>
    );
  }

  const balanceLabel = isOver
    ? `over by ${fmtDuration(overByMin)}`
    : `${fmtDuration(bufferMin)} buffer left`;

  return (
    <Card className="sticky top-0 z-10 flex flex-col gap-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
          <Icon name="Clock" size="sm" aria-hidden />
          <span className="font-medium">Done by {fmtTime(projectedFinishAt)}</span>
          <span className="text-slate-400 dark:text-slate-500">•</span>
          <span className="tabular-nums">
            {fmtDuration(elapsedSinceCommitMin)} of {fmtDuration(workdayMinutes)} day
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showDelta && (
            <span
              className={clsx(
                'inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium tabular-nums',
                plannedDeltaMinutes! > 0
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-700/40 dark:text-slate-300',
              )}
              aria-label={`${fmtSignedDuration(plannedDeltaMinutes!)} versus the plan you committed to this morning`}
            >
              <Icon
                name={plannedDeltaMinutes! > 0 ? 'TrendingUp' : 'TrendingDown'}
                size="xs"
                aria-hidden
              />
              {fmtSignedDuration(plannedDeltaMinutes!)} vs commit
            </span>
          )}
          <span
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className={clsx(
              'inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium',
              isOver
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
                : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300',
            )}
          >
            <Icon name={isOver ? 'AlertTriangle' : 'Check'} size="sm" aria-hidden />
            <span>{balanceLabel}</span>
          </span>
        </div>
      </div>
      <ProgressBar
        value={dayProgressPct}
        tone={isOver ? 'warning' : 'success'}
        label={`${fmtDuration(elapsedSinceCommitMin)} of ${fmtDuration(workdayMinutes)} day used`}
      />
    </Card>
  );
}
