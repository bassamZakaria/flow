import { Users } from 'lucide-react';
import { StandupData } from '@/core/types/standup';
import { sortMembersAlpha } from '@/core/utils/standup';
import { EmptyState } from '@/ui/components/shared/empty-state';
import { StandupMemberCard } from '../member-card';

interface Props {
  report: StandupData;
}

export function TeamView({ report }: Props) {
  const members = sortMembersAlpha(report.members);

  if (members.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No team members"
        description="Add members to this workspace to see their standup."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
      {members.map((m) => (
        <StandupMemberCard key={m.user.uuid} member={m} dayName={report.dayName} />
      ))}
    </div>
  );
}
