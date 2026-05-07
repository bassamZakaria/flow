import { Badge, Card } from '@/ui/primitives';
import { Stack } from '@/ui/atoms';
import type { ReportColumn, ReportResult } from '@/core/types/reports';

interface GenericTableViewProps {
  result: ReportResult;
}

export function GenericTableView({ result }: GenericTableViewProps) {
  const columns = result.columns ?? [];
  const rows = result.rows ?? [];
  const summary = result.summary;

  return (
    <Stack gap="lg">
      {summary && Object.keys(summary).length > 0 && <SummaryGrid summary={summary} />}

      {columns.length === 0 ? (
        <pre className="overflow-auto rounded-lg bg-slate-50 p-4 text-xs text-slate-700 dark:bg-slate-900/40 dark:text-slate-200">
          {JSON.stringify(result, null, 2)}
        </pre>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
          <table className="min-w-full divide-y divide-slate-200 text-sm dark:divide-slate-700">
            <thead className="bg-slate-50 dark:bg-slate-800/60">
              <tr>
                {columns.map((col) => (
                  <th
                    key={col.key}
                    scope="col"
                    className="whitespace-nowrap px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400"
                  >
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((row, rowIdx) => (
                <tr key={rowIdx} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-2 align-top text-slate-700 dark:text-slate-200">
                      <Cell column={col} value={row[col.key]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {result.meta?.truncated && (
        <p className="text-xs text-amber-600 dark:text-amber-400">
          Results truncated — narrow filters to see more.
        </p>
      )}
    </Stack>
  );
}

function SummaryGrid({ summary }: { summary: Record<string, number | string> }) {
  const entries = Object.entries(summary);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {entries.map(([key, value]) => (
        <Card key={key} className="p-4">
          <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {humanize(key)}
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {String(value)}
          </p>
        </Card>
      ))}
    </div>
  );
}

function Cell({ column, value }: { column: ReportColumn; value: unknown }) {
  if (value === null || value === undefined || value === '') {
    return <span className="text-slate-400 dark:text-slate-500">—</span>;
  }
  switch (column.type) {
    case 'date':
      return <span className="whitespace-nowrap">{formatDate(value)}</span>;
    case 'duration':
      return <span className="whitespace-nowrap">{formatDuration(value)}</span>;
    case 'badge':
      return <Badge>{String(value)}</Badge>;
    case 'number':
      return <span className="tabular-nums">{String(value)}</span>;
    default:
      return <span className="break-words">{String(value)}</span>;
  }
}

function humanize(key: string): string {
  return key
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/^./, (c) => c.toUpperCase())
    .trim();
}

function formatDate(value: unknown): string {
  const d = new Date(value as string | number | Date);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatDuration(value: unknown): string {
  const hours = Number(value);
  if (!Number.isFinite(hours)) return String(value);
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  const days = hours / 24;
  return `${days.toFixed(1)}d`;
}
