import { StandupSquadSummary } from '@/core/types/standup';
import { Icon } from '@/ui/atoms';

interface Props {
  squads: StandupSquadSummary[];
  memberNameByUuid: Map<string, string>;
}

export function StandupSquadSection({ squads, memberNameByUuid }: Props) {
  if (squads.length === 0) return null;

  return (
    <section className="rounded-md border border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900">
      <header className="flex items-center gap-2 border-b border-gray-200 px-4 py-2.5 dark:border-gray-800">
        <Icon name="Users" size="sm" className="shrink-0 text-gray-500" />
        <h2 className="text-sm font-medium text-gray-900 dark:text-gray-100">Squads</h2>
        <span className="ml-auto text-xs text-gray-500">{squads.length} total</span>
      </header>
      <div className="divide-y divide-gray-100 dark:divide-gray-800">
        {squads.map((s) => {
          const leadUuid = s.lead?.uuid;
          const memberNames = s.memberUuids
            .filter((u) => u !== leadUuid)
            .map((u) => memberNameByUuid.get(u) ?? '—');
          return (
            <div
              key={s.uuid}
              className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs"
            >
              <span
                className="inline-block h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: s.color }}
                aria-hidden
              />
              <span className="min-w-0 truncate font-medium text-gray-900 dark:text-gray-100">
                {s.name}
              </span>
              <span className="shrink-0 text-gray-500">·</span>
              <span className="shrink-0 text-gray-500">
                Lead:{' '}
                <span className="font-medium text-gray-700 dark:text-gray-200">
                  {s.lead ? `${s.lead.firstName} ${s.lead.lastName}` : '—'}
                </span>
              </span>
              {memberNames.length > 0 && (
                <>
                  <span className="shrink-0 text-gray-500">·</span>
                  <span className="min-w-0 flex-1 truncate text-gray-600 dark:text-gray-400">
                    Members: {memberNames.join(', ')}
                  </span>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
