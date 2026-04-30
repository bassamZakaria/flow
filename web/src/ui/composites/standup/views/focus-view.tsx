import { useEffect, useMemo, useState } from 'react';
import { User as UserIcon } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import { StandupData } from '@/core/types/standup';
import { sortMembersAlpha } from '@/core/utils/standup';
import { EmptyState } from '@/ui/primitives';
import { StandupMemberCard } from '../member-card';

interface Props {
  report: StandupData;
}

export function FocusView({ report }: Props) {
  const members = useMemo(() => sortMembersAlpha(report.members), [report.members]);
  const [query, setQuery] = useState('');
  const [selectedUuid, setSelectedUuid] = useState<string | null>(members[0]?.user.uuid ?? null);

  useEffect(() => {
    if (!selectedUuid && members[0]) setSelectedUuid(members[0].user.uuid);
    if (selectedUuid && !members.some((m) => m.user.uuid === selectedUuid)) {
      setSelectedUuid(members[0]?.user.uuid ?? null);
    }
  }, [members, selectedUuid]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) =>
      `${m.user.firstName} ${m.user.lastName}`.toLowerCase().includes(q),
    );
  }, [members, query]);

  const selected = members.find((m) => m.user.uuid === selectedUuid) ?? null;

  if (members.length === 0) {
    return <EmptyState icon={UserIcon} title="No members to focus on" />;
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Icon name="Search" size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search person"
            aria-label="Search person"
            className="h-8 w-full rounded-md border border-slate-200 bg-white pl-7 pr-2 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          />
        </div>
        <div className="max-h-[60vh] space-y-0.5 overflow-y-auto rounded-md border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-800">
          {filtered.length === 0 ? (
            <div className="p-3 text-center text-xs text-slate-500 dark:text-slate-400">No matches.</div>
          ) : (
            filtered.map((m) => {
              const active = m.user.uuid === selectedUuid;
              return (
                <button
                  key={m.user.uuid}
                  onClick={() => setSelectedUuid(m.user.uuid)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors ${
                    active
                      ? 'bg-brand-500/10 text-brand-600 dark:text-brand-300'
                      : 'text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <span className="truncate">{m.user.firstName} {m.user.lastName}</span>
                </button>
              );
            })
          )}
        </div>
      </div>

      <div>
        {selected ? (
          <StandupMemberCard member={selected} dayName={report.dayName} expanded />
        ) : (
          <EmptyState icon={UserIcon} title="Pick someone" description="Select a person on the left to see their full standup." />
        )}
      </div>
    </div>
  );
}
