import type { AuditLogEntry } from '@/core/types/audit';

interface Props {
  items: AuditLogEntry[];
  isLoading: boolean;
}

export function AuditLogTable({ items, isLoading }: Props) {
  if (isLoading && items.length === 0) {
    return (
      <div className="space-y-2 py-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="h-8 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-700"
          />
        ))}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
        No events match your filters.
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
            <th className="py-2 font-medium">Time</th>
            <th className="py-2 font-medium">Actor</th>
            <th className="py-2 font-medium">Action</th>
            <th className="py-2 font-medium">Resource</th>
            <th className="py-2 font-medium">IP</th>
            <th className="py-2 font-medium">Details</th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr
              key={row.uuid}
              className="border-b border-slate-100 align-top dark:border-slate-800"
            >
              <td className="py-2 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap pr-3">
                {new Date(row.createdAt).toLocaleString()}
              </td>
              <td
                className="py-2 max-w-[140px] truncate pr-3 text-slate-700 dark:text-slate-300"
                title={row.actorUserUuid ?? ''}
              >
                {row.actorUserUuid ?? <span className="text-slate-400">system</span>}
              </td>
              <td className="py-2 pr-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                {row.action}
              </td>
              <td
                className="py-2 max-w-[200px] truncate pr-3 text-slate-700 dark:text-slate-300"
                title={`${row.resourceType ?? ''}:${row.resourceUuid ?? ''}`}
              >
                {row.resourceType ? (
                  `${row.resourceType}:${row.resourceUuid?.slice(0, 8) ?? ''}`
                ) : (
                  <span className="text-slate-400">—</span>
                )}
              </td>
              <td className="py-2 pr-3 text-xs text-slate-500 dark:text-slate-400">
                {row.ipAddress ?? '—'}
              </td>
              <td className="py-2 max-w-[320px] truncate">
                <code className="text-xs text-slate-600 dark:text-slate-400">
                  {row.metadata ? JSON.stringify(row.metadata) : ''}
                </code>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
