import { useMemo } from 'react';
import { Badge, Card } from '@/ui/primitives';
import { Stack, Inline, Icon } from '@/ui/atoms';
import type { ReportResult } from '@/core/types/reports';

interface DailyDwellRow {
  uuid: string;
  taskKey: string;
  title: string;
  project: string;
  priority: string;
  assignee: string | null;
  dwellHours: number;
  createdAt: string | Date;
  _group?: string;
}

interface DailyDwellViewProps {
  result: ReportResult;
}

export function DailyDwellView({ result }: DailyDwellViewProps) {
  const rows = (result.rows ?? []) as unknown as DailyDwellRow[];
  const threshold = Number(result.summary?.thresholdHours ?? 24);
  const summary = result.summary;

  const grouped = useMemo(() => groupRows(rows), [rows]);

  return (
    <Stack gap="lg">
      {summary && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <SummaryCard label="Tasks waiting" value={String(summary.total ?? 0)} />
          <SummaryCard label="Threshold" value={`${threshold}h`} />
          <SummaryCard
            label="Oldest"
            value={formatHours(Number(summary.oldestHours ?? 0))}
            tone={Number(summary.oldestHours ?? 0) >= threshold * 2 ? 'danger' : 'warning'}
          />
          <SummaryCard
            label={`≥ 2× breach`}
            value={String(summary.breached2x ?? 0)}
            tone="danger"
          />
        </div>
      )}

      {rows.length === 0 ? (
        <Card className="p-8 text-center">
          <Icon name="check-circle-2" size="lg" className="mx-auto text-emerald-500" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            Nothing dwelling
          </h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            No tasks have been waiting longer than {threshold}h.
          </p>
        </Card>
      ) : (
        grouped.map(([group, groupRows]) => (
          <Stack key={group ?? '__all'} gap="sm">
            {group && (
              <Inline justify="between" align="center">
                <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  {group}
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {groupRows.length} task{groupRows.length === 1 ? '' : 's'}
                </span>
              </Inline>
            )}
            <DwellTable rows={groupRows} threshold={threshold} />
          </Stack>
        ))
      )}

      {result.meta?.truncated && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Results truncated at 500 rows — narrow the scope to see more.
        </p>
      )}
    </Stack>
  );
}

function DwellTable({ rows, threshold }: { rows: DailyDwellRow[]; threshold: number }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
      <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
        <thead className="bg-slate-50 dark:bg-slate-800/60">
          <tr>
            <th className="whitespace-nowrap px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Task
            </th>
            <th className="whitespace-nowrap px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Title
            </th>
            <th className="whitespace-nowrap px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Priority
            </th>
            <th className="whitespace-nowrap px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Assignee
            </th>
            <th className="whitespace-nowrap px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Dwell
            </th>
            <th className="whitespace-nowrap px-4 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Created
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
          {rows.map((row) => (
            <tr key={row.uuid} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
              <td className="whitespace-nowrap px-4 py-2 font-mono text-xs text-slate-500 dark:text-slate-400">
                {row.taskKey}
              </td>
              <td className="px-4 py-2 text-slate-800 dark:text-slate-100">
                <span className="line-clamp-2">{row.title}</span>
              </td>
              <td className="px-4 py-2">
                <Badge>{row.priority}</Badge>
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-slate-700 dark:text-slate-200">
                {row.assignee ?? <span className="text-slate-400">— Unassigned —</span>}
              </td>
              <td className="whitespace-nowrap px-4 py-2">
                <DwellChip hours={row.dwellHours} threshold={threshold} />
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-slate-500 dark:text-slate-400">
                {formatDate(row.createdAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DwellChip({ hours, threshold }: { hours: number; threshold: number }) {
  const tone =
    hours >= threshold * 2
      ? 'bg-red-50 text-red-700 ring-red-200 dark:bg-red-500/10 dark:text-red-300 dark:ring-red-500/30'
      : 'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/30';
  return (
    <span className={`inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tone}`}>
      {formatHours(hours)}
    </span>
  );
}

function SummaryCard({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'warning' | 'danger';
}) {
  const valueColor =
    tone === 'danger'
      ? 'text-red-600 dark:text-red-400'
      : tone === 'warning'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-slate-900 dark:text-white';
  return (
    <Card className="p-4">
      <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-semibold ${valueColor}`}>{value}</p>
    </Card>
  );
}

function groupRows(rows: DailyDwellRow[]): Array<[string | undefined, DailyDwellRow[]]> {
  if (rows.length === 0 || !rows[0]._group) {
    return [[undefined, rows]];
  }
  const map = new Map<string, DailyDwellRow[]>();
  for (const row of rows) {
    const key = row._group ?? '— No group —';
    const arr = map.get(key) ?? [];
    arr.push(row);
    map.set(key, arr);
  }
  return Array.from(map.entries());
}

function formatHours(hours: number): string {
  if (!Number.isFinite(hours)) return '—';
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  return `${(hours / 24).toFixed(1)}d`;
}

function formatDate(value: string | Date): string {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
