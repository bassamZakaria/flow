import { StandupData } from '@/core/types/standup';
import { Icon } from '@/ui/atoms';
import { sortMembersAlpha } from '@/core/utils/standup';
import { formatDuration } from '@/core/utils/formatters';
import { Card } from '@/ui/primitives/card';

interface Props {
  report: StandupData;
  generatedAtLabel: string;
  timezone: string;
}

export function StandupActionItems({ report, generatedAtLabel, timezone }: Props) {
  const members = sortMembersAlpha(report.members);
  const under = members.filter((m) => m.totalMinutes > 0 && m.totalMinutes < 300);
  const missing = members.filter((m) => m.missingDataTasks.length > 0).slice(0, 5);
  const clean =
    report.totalOverdue === 0 &&
    under.length === 0 &&
    missing.length === 0;

  return (
    <Card className="p-4">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-slate-300">
        Action items for today
      </h2>
      <ul className="mt-2 space-y-1 text-sm">
        {report.totalOverdue > 0 && (
          <li className="text-red-600 dark:text-red-400">
            {report.totalOverdue} overdue task(s) — need timeline update
          </li>
        )}
        {under.map((m) => (
          <li key={m.user.uuid} className="text-amber-600 dark:text-amber-400">
            {m.user.firstName}: only {formatDuration(m.totalMinutes)} logged — please clarify
          </li>
        ))}
        {missing.map((m) => (
          <li key={m.user.uuid} className="text-slate-600 dark:text-slate-400">
            {m.user.firstName}: {m.missingDataTasks.length} task(s) missing estimates/due dates
          </li>
        ))}
        {clean && (
          <li className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <Icon name="CheckCircle2" size="sm" /> No critical action items detected.
          </li>
        )}
      </ul>
      <div className="mt-3 text-xs text-slate-400 dark:text-slate-500">
        Generated {generatedAtLabel} — times shown in your local timezone ({timezone})
      </div>
    </Card>
  );
}
