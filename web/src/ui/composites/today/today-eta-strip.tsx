import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/ui/atoms';
import { Card } from '@/ui/primitives';

interface TodayEtaStripProps {
  totalPlannedMinutes: number;
  workdayMinutes: number;
  // Wall-clock minutes already worked today (sum of actuals across plan items).
  actualMinutesSoFar: number;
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

/**
 * Footer strip showing the projected finish time vs the user's working day.
 * Recomputes locally on every minute (1-min interval, debounced aria-live so
 * screen readers don't get spammed). Server data is fed in from the page.
 *
 * Per spec, we never use the word "late". When projected finish exceeds the
 * working day, we say "over by Xh Ym".
 */
export function TodayEtaStrip({
  totalPlannedMinutes,
  workdayMinutes,
  actualMinutesSoFar,
}: TodayEtaStripProps) {
  // Re-render once per minute so the projected finish ETA stays accurate.
  const [, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Debounce aria-live so the announcement only fires on meaningful changes
  // (per the a11y spec): once per minute is the cadence, but the announcer
  // only updates when the rounded-minute over-by value changes.
  const lastAnnouncedRef = useRef<string>('');

  const minutesRemaining = Math.max(0, totalPlannedMinutes - actualMinutesSoFar);
  const projectedFinish = new Date(Date.now() + minutesRemaining * 60_000);
  const overByMinutes = Math.max(0, totalPlannedMinutes - workdayMinutes);
  const isOver = overByMinutes > 0;

  const projectedLabel = `Done by ${fmtTime(projectedFinish)}`;
  const balanceLabel = isOver
    ? `over by ${fmtDuration(overByMinutes)}`
    : `${fmtDuration(workdayMinutes - totalPlannedMinutes)} buffer left`;
  const announcement = `${projectedLabel}. ${balanceLabel}.`;
  if (announcement !== lastAnnouncedRef.current) {
    lastAnnouncedRef.current = announcement;
  }

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
        <Icon name="Clock" size="sm" aria-hidden />
        <span className="font-medium">{projectedLabel}</span>
        <span className="text-slate-400 dark:text-slate-500">•</span>
        <span className="tabular-nums">
          {fmtDuration(totalPlannedMinutes)} planned / {fmtDuration(workdayMinutes)} day
        </span>
      </div>
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className={
          isOver
            ? 'inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2.5 py-1 text-sm font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300'
            : 'inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-2.5 py-1 text-sm font-medium text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300'
        }
      >
        <Icon name={isOver ? 'AlertTriangle' : 'Check'} size="sm" aria-hidden />
        <span>{balanceLabel}</span>
      </div>
    </Card>
  );
}
