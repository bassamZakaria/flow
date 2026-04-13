import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Clock, Download } from 'lucide-react';
import { apiClient } from '@/core/api/client';
import { useUsers } from '@/core/hooks/use-users';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { formatDuration } from '@/core/utils/formatters';
import { TimeEntry, User } from '@/core/types/domain';

export function TimesheetsPage() {
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [dateTo, setDateTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedUser, setSelectedUser] = useState('');

  const { data: entriesData, isLoading } = useQuery({
    queryKey: ['timesheets', dateFrom, dateTo, selectedUser],
    queryFn: () =>
      apiClient.get<{ items: TimeEntry[]; meta: unknown }>('/time-entries', {
        from: new Date(dateFrom).toISOString(),
        to: new Date(dateTo + 'T23:59:59').toISOString(),
        ...(selectedUser ? { userUuid: selectedUser } : {}),
        pageSize: 500,
      }),
  });
  const entries = entriesData?.items ?? [];

  const byUser = useMemo(() => {
    const map = new Map<number, { user: User | null; entries: TimeEntry[]; total: number }>();
    for (const e of entries) {
      const uid = e.userId;
      if (!map.has(uid)) {
        const u = users.find((x) => x.id === uid) ?? null;
        map.set(uid, { user: u, entries: [], total: 0 });
      }
      const row = map.get(uid)!;
      row.entries.push(e);
      row.total += e.durationMinutes ?? 0;
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [entries, users]);

  const grandTotal = byUser.reduce((s, r) => s + r.total, 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <Clock size={20} />
          </div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Timesheets</h1>
        </div>
      </div>

      {/* Filters */}
      <Card className="flex flex-wrap items-end gap-4 p-4">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">From</label>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">To</label>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">User</label>
          <Select value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)} className="w-48">
            <option value="">All users</option>
            {users.map((u) => (
              <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName}</option>
            ))}
          </Select>
        </div>
        <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
          Total: {formatDuration(grandTotal)}
        </div>
      </Card>

      {isLoading && <div className="text-sm text-slate-500">Loading…</div>}

      {/* Per-user breakdown */}
      {byUser.map((row) => (
        <Card key={row.user?.uuid ?? 'unknown'} className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Avatar name={row.user ? `${row.user.firstName} ${row.user.lastName}` : 'Unknown'} />
              <div>
                <div className="font-medium text-slate-900 dark:text-white">
                  {row.user ? `${row.user.firstName} ${row.user.lastName}` : 'Unknown user'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{row.user?.email}</div>
              </div>
            </div>
            <div className="text-lg font-semibold text-brand-500">{formatDuration(row.total)}</div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">Task</th>
                  <th className="py-1.5 pr-3">Description</th>
                  <th className="py-1.5 pr-3">Date</th>
                  <th className="py-1.5 pr-3">Duration</th>
                  <th className="py-1.5">Type</th>
                </tr>
              </thead>
              <tbody>
                {row.entries.map((e) => (
                  <tr key={e.uuid} className="border-t border-slate-100 dark:border-slate-700">
                    <td className="py-1.5 pr-3 text-slate-700 dark:text-slate-300">
                      {e.task ? `${e.task.title}` : `Task #${e.taskId}`}
                    </td>
                    <td className="py-1.5 pr-3 text-slate-500 dark:text-slate-400">{e.description || '—'}</td>
                    <td className="py-1.5 pr-3 text-slate-500 dark:text-slate-400">
                      {new Date(e.startTime).toLocaleDateString()}
                    </td>
                    <td className="py-1.5 pr-3 font-medium text-slate-700 dark:text-slate-300">
                      {formatDuration(e.durationMinutes)}
                    </td>
                    <td className="py-1.5 text-xs text-slate-400">{e.isManual ? 'Manual' : 'Timer'}</td>
                  </tr>
                ))}
                {row.entries.length === 0 && (
                  <tr><td colSpan={5} className="py-4 text-center text-sm text-slate-500">No entries</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ))}

      {!isLoading && byUser.length === 0 && (
        <Card className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
          No time entries in this period.
        </Card>
      )}
    </div>
  );
}
