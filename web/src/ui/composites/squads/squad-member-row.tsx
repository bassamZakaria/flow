import { Avatar, Badge, Tooltip } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { tokens } from '@/ui/tokens';
import { SquadMember, SquadRole } from '@/core/types/domain';
import { displayUserName, displayUserInitials } from '@/core/utils/display';

interface Props {
  member: SquadMember;
  depthIndent: number;
  onEdit: (m: SquadMember) => void;
  onRemove: (m: SquadMember) => void;
}

export function SquadMemberRow({ member, depthIndent, onEdit, onRemove }: Props) {
  const isLead = member.role === SquadRole.Lead;
  const cap = Math.max(0, Math.min(200, member.capacityPercent));
  const fillPct = Math.min(100, cap);

  return (
    <div
      role="treeitem"
      aria-level={depthIndent + 2}
      className="group relative flex items-center gap-3 px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800/40"
      style={{ paddingLeft: depthIndent * 24 + 48 }}
      data-cy="squad-member-row"
      data-user-uuid={member.user.uuid}
    >
      <Avatar
        name={`${member.user.firstName} ${member.user.lastName}`}
        src={member.user.avatarUrl}
        size="sm"
        invited={!!member.user.invitedAt}
        initials={displayUserInitials(member.user)}
      />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-sm text-slate-900 dark:text-white">
            {displayUserName(member.user)}
          </span>
          {member.user.invitedAt && (
            <Badge tone="bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-400" className="shrink-0">
              Invited
            </Badge>
          )}
        </div>
        <div className="truncate text-xs text-slate-400 dark:text-slate-500">
          {member.user.email}
        </div>
      </div>

      {isLead && (
        <Badge tone={tokens.tone.warning} aria-label="Lead">
          <Icon name="Crown" size="sm" />
        </Badge>
      )}

      <Tooltip label={`${cap}% capacity`}>
        <button
          type="button"
          onClick={() => onEdit(member)}
          className="flex shrink-0 items-center gap-1.5 rounded px-1 py-0.5 hover:bg-slate-100 dark:hover:bg-slate-700"
          aria-label="Edit member capacity"
          data-cy="squad-member-capacity"
        >
          <span className="block h-1 w-16 rounded-full bg-slate-200 dark:bg-slate-700">
            <span
              className="block h-1 rounded-full bg-brand-500"
              style={{ width: `${fillPct}%` }}
            />
          </span>
          <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {cap}%
          </span>
        </button>
      </Tooltip>

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100">
        <Tooltip label="Edit">
          <button
            type="button"
            onClick={() => onEdit(member)}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            aria-label={`Edit ${member.user.firstName} ${member.user.lastName}`}
            data-cy="squad-member-edit"
          >
            <Icon name="Edit2" size="sm" />
          </button>
        </Tooltip>
        <Tooltip label="Remove">
          <button
            type="button"
            onClick={() => onRemove(member)}
            className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:text-slate-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            aria-label={`Remove ${member.user.firstName} ${member.user.lastName}`}
            data-cy="squad-member-remove"
          >
            <Icon name="UserMinus" size="sm" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
