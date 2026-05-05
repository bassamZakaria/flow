import { Avatar, Button, InlineEmpty } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import {
  SquadMember,
  SquadRole,
  SquadTreeNode,
} from '@/core/types/domain';
import type { SquadTreeNodeWithChildren } from './build-squad-tree';
import { SquadRenameInput } from './squad-rename-input';
import { SquadRowMenu } from './squad-row-menu';
import { SquadMemberRow } from './squad-member-row';

const ROW_INDENT_PX = 24;
const VISIBLE_MEMBER_LIMIT = 50;

interface Props {
  node: SquadTreeNodeWithChildren;
  allSquads: SquadTreeNode[];
  expanded: Set<string>;
  renaming: string | null;
  membersBySquadUuid: Record<string, SquadMember[] | undefined>;
  membersLoadingSet: Set<string>;
  membersErroredSet: Set<string>;
  pendingSquadUuid: string | null;
  showAllSet: Set<string>;
  onToggleExpand: (uuid: string) => void;
  onStartRename: (uuid: string) => void;
  onCommitRename: (uuid: string, name: string) => void;
  onCancelRename: () => void;
  onAddMember: (squad: SquadTreeNode) => void;
  onMove: (squad: SquadTreeNode, parentUuid: string | null) => void;
  onDelete: (squad: SquadTreeNode) => void;
  onEditMember: (squad: SquadTreeNode, m: SquadMember) => void;
  onRemoveMember: (squad: SquadTreeNode, m: SquadMember) => void;
  onRetryMembers: (uuid: string) => void;
  onToggleShowAll: (uuid: string) => void;
}

export function SquadTreeRow(props: Props) {
  const {
    node,
    allSquads,
    expanded,
    renaming,
    membersBySquadUuid,
    membersLoadingSet,
    membersErroredSet,
    pendingSquadUuid,
    showAllSet,
    onToggleExpand,
    onStartRename,
    onCommitRename,
    onCancelRename,
    onAddMember,
    onMove,
    onDelete,
    onEditMember,
    onRemoveMember,
    onRetryMembers,
    onToggleShowAll,
  } = props;
  const { squad, depth, children } = node;
  const isOpen = expanded.has(squad.uuid);
  const isRenaming = renaming === squad.uuid;
  const indentPx = depth * ROW_INDENT_PX;
  const isPending = pendingSquadUuid === squad.uuid;
  const members = membersBySquadUuid[squad.uuid] ?? [];
  const isLoadingMembers = membersLoadingSet.has(squad.uuid) && !members.length;
  const erroredMembers = membersErroredSet.has(squad.uuid);
  const showAll = showAllSet.has(squad.uuid);
  const visible = showAll ? members : members.slice(0, VISIBLE_MEMBER_LIMIT);
  const hidden = Math.max(0, members.length - VISIBLE_MEMBER_LIMIT);
  const leadCount = members.filter((m) => m.role === SquadRole.Lead).length;
  const avatars = members.slice(0, 4);
  const extra = Math.max(0, members.length - avatars.length);

  return (
    <>
      <div
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={isOpen}
        data-cy="squad-row"
        data-squad-uuid={squad.uuid}
        className={`group relative flex items-center gap-3 border-b border-slate-100 px-3 py-2 last:border-b-0 dark:border-slate-800 ${
          isPending ? 'pointer-events-none opacity-60' : ''
        }`}
        style={{ paddingLeft: indentPx + 12 }}
      >
        {depth > 0 && (
          <span
            aria-hidden
            className="absolute top-0 bottom-0 border-l-2 border-slate-100 dark:border-slate-700"
            style={{ left: indentPx + 4 }}
          />
        )}

        <button
          type="button"
          onClick={() => onToggleExpand(squad.uuid)}
          aria-label={isOpen ? `Collapse ${squad.name}` : `Expand ${squad.name}`}
          className="flex shrink-0 items-center text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
          data-cy="squad-row-toggle"
        >
          <Icon name={isOpen ? 'ChevronDown' : 'ChevronRight'} size="sm" />
        </button>

        <span
          className="h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: squad.color }}
          aria-hidden
        />

        <div className="min-w-0 flex-1" onDoubleClick={() => onStartRename(squad.uuid)}>
          {isRenaming ? (
            <SquadRenameInput
              initialValue={squad.name}
              isPending={isPending}
              onCommit={(name) => onCommitRename(squad.uuid, name)}
              onCancel={onCancelRename}
            />
          ) : (
            <div className="flex items-baseline gap-2">
              <span
                className="truncate text-sm font-medium text-slate-900 dark:text-white"
                data-cy="squad-row-name"
              >
                {squad.name}
              </span>
              {squad.description && (
                <span className="truncate text-xs text-slate-400 dark:text-slate-500">
                  {squad.description}
                </span>
              )}
            </div>
          )}
        </div>

        {leadCount > 0 && (
          <span
            className="flex shrink-0 items-center gap-0.5 text-xs text-amber-500"
            aria-label={`${leadCount} lead${leadCount === 1 ? '' : 's'}`}
          >
            <Icon name="Crown" size="sm" />
            <span className="tabular-nums">{leadCount}</span>
          </span>
        )}

        <span
          className="shrink-0 text-xs tabular-nums text-slate-400 dark:text-slate-500"
          aria-label={`${members.length} member${members.length === 1 ? '' : 's'}`}
        >
          {members.length}
        </span>

        <div className="flex shrink-0 items-center" aria-hidden>
          {avatars.map((m, i) => (
            <span key={m.uuid} className={i === 0 ? '' : '-ml-1.5'}>
              <Avatar
                name={`${m.user.firstName} ${m.user.lastName}`}
                src={m.user.avatarUrl}
                size="sm"
              />
            </span>
          ))}
          {extra > 0 && (
            <span className="-ml-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-white bg-slate-200 text-2xs font-medium text-slate-600 dark:border-slate-900 dark:bg-slate-700 dark:text-slate-200">
              +{extra}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          <button
            type="button"
            onClick={() => onStartRename(squad.uuid)}
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            aria-label={`Rename ${squad.name}`}
            data-cy="squad-row-rename"
          >
            <Icon name="Edit2" size="sm" />
          </button>
          <SquadRowMenu
            squad={squad}
            allSquads={allSquads}
            onAddMember={() => onAddMember(squad)}
            onMove={(p) => onMove(squad, p)}
            onDelete={() => onDelete(squad)}
          />
        </div>
      </div>

      {isOpen && (
        <div role="group" data-cy="squad-row-children">
          {isLoadingMembers && (
            <div
              className="px-3 py-2 text-xs text-slate-400"
              style={{ paddingLeft: indentPx + 48 }}
            >
              Loading members…
            </div>
          )}

          {erroredMembers && (
            <div
              className="flex items-center gap-2 px-3 py-2 text-xs text-red-600 dark:text-red-400"
              style={{ paddingLeft: indentPx + 48 }}
              data-cy="squad-members-error"
            >
              Failed to load members
              <Button size="sm" variant="ghost" onClick={() => onRetryMembers(squad.uuid)}>
                Retry
              </Button>
            </div>
          )}

          {!isLoadingMembers && !erroredMembers && members.length === 0 && (
            <div style={{ paddingLeft: indentPx + 48 }} className="px-3 py-2">
              <InlineEmpty icon="UserPlus">No members yet.</InlineEmpty>
            </div>
          )}

          {visible.map((m) => (
            <SquadMemberRow
              key={m.uuid}
              member={m}
              depthIndent={depth}
              onEdit={(mm) => onEditMember(squad, mm)}
              onRemove={(mm) => onRemoveMember(squad, mm)}
            />
          ))}

          {hidden > 0 && !showAll && (
            <button
              type="button"
              onClick={() => onToggleShowAll(squad.uuid)}
              className="block py-2 text-xs text-brand-500 hover:text-brand-600 dark:text-brand-400 dark:hover:text-brand-300"
              style={{ paddingLeft: indentPx + 48 }}
              data-cy="squad-show-more"
            >
              Show {hidden} more
            </button>
          )}

          {!isLoadingMembers && !erroredMembers && (
            <button
              type="button"
              onClick={() => onAddMember(squad)}
              className="flex items-center gap-1.5 py-2 text-xs font-medium text-brand-500 hover:text-brand-600 dark:text-brand-400 dark:hover:text-brand-300"
              style={{ paddingLeft: indentPx + 48 }}
              data-cy="squad-add-member-inline"
            >
              <Icon name="UserPlus" size="sm" /> Add member
            </button>
          )}

          {children.map((child) => (
            <SquadTreeRow key={child.squad.uuid} {...props} node={child} />
          ))}
        </div>
      )}
    </>
  );
}
