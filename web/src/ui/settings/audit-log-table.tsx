import type { AuditLogEntry } from '@/core/types/audit';

interface Props {
  items: AuditLogEntry[];
  isLoading: boolean;
}

function formatMetadata(meta: unknown): { full: string; truncated: string; isTruncated: boolean } {
  if (!meta) return { full: '', truncated: '', isTruncated: false };
  const full = typeof meta === 'string' ? meta : JSON.stringify(meta);
  const isTruncated = full.length > 60;
  return { full, truncated: isTruncated ? `${full.slice(0, 60)}…` : full, isTruncated };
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
    <>
      {/* Desktop table */}
      <div className="hidden overflow-x-auto md:block">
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
            {items.map((row) => {
              const meta = formatMetadata(row.metadata);
              return (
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
                    {row.actorUserUuid ?? <span className="text-slate-400 dark:text-slate-500">system</span>}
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
                      <span className="text-slate-400 dark:text-slate-500">—</span>
                    )}
                  </td>
                  <td className="py-2 pr-3 text-xs text-slate-500 dark:text-slate-400">
                    {row.ipAddress ?? '—'}
                  </td>
                  <td className="py-2 max-w-[320px]">
                    {meta.full ? (
                      meta.isTruncated ? (
                        <details className="text-xs text-slate-600 dark:text-slate-400">
                          <summary className="cursor-pointer truncate">
                            <code>{meta.truncated}</code>{' '}
                            <span className="text-brand-500 dark:text-brand-400">Show</span>
                          </summary>
                          <pre className="mt-1 whitespace-pre-wrap break-all rounded bg-slate-50 p-2 dark:bg-slate-800/50">
                            {meta.full}
                          </pre>
                        </details>
                      ) : (
                        <code className="text-xs text-slate-600 dark:text-slate-400">{meta.full}</code>
                      )
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="divide-y divide-slate-200 md:hidden dark:divide-slate-700">
        {items.map((row) => {
          const meta = formatMetadata(row.metadata);
          return (
            <div key={row.uuid} className="space-y-1 py-3">
              <div className="font-mono text-xs text-slate-700 dark:text-slate-300">
                {row.action}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                <span>{new Date(row.createdAt).toLocaleString()}</span>
                <span className="truncate">
                  {row.actorUserUuid ?? 'system'}
                </span>
              </div>
              {row.resourceType && (
                <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                  {row.resourceType}:{row.resourceUuid?.slice(0, 8) ?? ''}
                </div>
              )}
              {meta.full && (
                <details className="text-xs text-slate-600 dark:text-slate-400">
                  <summary className="cursor-pointer text-brand-500 dark:text-brand-400">
                    Show details
                  </summary>
                  <pre className="mt-1 whitespace-pre-wrap break-all rounded bg-slate-50 p-2 dark:bg-slate-800/50">
                    {meta.full}
                  </pre>
                </details>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
