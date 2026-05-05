import { useMemo, useState } from 'react';
import {
  SquadMember,
  SquadRole,
  SquadTreeNode,
  User,
} from '@/core/types/domain';
import { buildSquadTree } from './build-squad-tree';
import { SquadTreeRow } from './squad-tree-row';
import { AddMemberDialog } from './add-member-dialog';
import { EditMemberSideSheet } from './edit-member-side-sheet';

interface Props {
  squads: SquadTreeNode[];
  allSquads: SquadTreeNode[];
  users: User[];
  membersBySquadUuid: Record<string, SquadMember[] | undefined>;
  membersLoadingSet: Set<string>;
  membersErroredSet: Set<string>;
  expanded: Set<string>;
  pendingSquadUuid: string | null;
  pendingMemberMutation: boolean;
  onToggleExpand: (squadUuid: string) => void;
  onRename: (squadUuid: string, name: string) => void;
  onMove: (squadUuid: string, parentUuid: string | null) => void;
  onDelete: (squad: SquadTreeNode) => void;
  onAddMember: (
    squadUuid: string,
    userUuid: string,
    role: SquadRole,
    capacityPercent: number,
  ) => Promise<void>;
  onUpdateMember: (
    squadUuid: string,
    userUuid: string,
    updates: { role: SquadRole; capacityPercent: number },
  ) => Promise<void>;
  onRemoveMember: (squad: SquadTreeNode, member: SquadMember) => void;
  onRetryMembers: (squadUuid: string) => void;
}

export function SquadTreeTable({
  squads,
  allSquads,
  users,
  membersBySquadUuid,
  membersLoadingSet,
  membersErroredSet,
  expanded,
  pendingSquadUuid,
  pendingMemberMutation,
  onToggleExpand,
  onRename,
  onMove,
  onDelete,
  onAddMember,
  onUpdateMember,
  onRemoveMember,
  onRetryMembers,
}: Props) {
  const tree = useMemo(() => buildSquadTree(squads), [squads]);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [showAllSet, setShowAllSet] = useState<Set<string>>(new Set());

  const [addTargetSquad, setAddTargetSquad] = useState<SquadTreeNode | null>(null);
  const [editContext, setEditContext] = useState<{
    squad: SquadTreeNode;
    member: SquadMember;
  } | null>(null);

  function toggleShowAll(uuid: string) {
    setShowAllSet((prev) => {
      const next = new Set(prev);
      if (next.has(uuid)) next.delete(uuid);
      else next.add(uuid);
      return next;
    });
  }

  function commitRename(uuid: string, name: string) {
    setRenaming(null);
    onRename(uuid, name);
  }

  return (
    <div
      role="tree"
      aria-label="Squads tree"
      data-cy="squad-tree-table"
      className="overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
    >
      {tree.map((node) => (
        <SquadTreeRow
          key={node.squad.uuid}
          node={node}
          allSquads={allSquads}
          expanded={expanded}
          renaming={renaming}
          membersBySquadUuid={membersBySquadUuid}
          membersLoadingSet={membersLoadingSet}
          membersErroredSet={membersErroredSet}
          pendingSquadUuid={pendingSquadUuid}
          showAllSet={showAllSet}
          onToggleExpand={onToggleExpand}
          onStartRename={(uuid) => setRenaming(uuid)}
          onCommitRename={commitRename}
          onCancelRename={() => setRenaming(null)}
          onAddMember={(squad) => setAddTargetSquad(squad)}
          onMove={(squad, parentUuid) => onMove(squad.uuid, parentUuid)}
          onDelete={onDelete}
          onEditMember={(squad, member) => setEditContext({ squad, member })}
          onRemoveMember={onRemoveMember}
          onRetryMembers={onRetryMembers}
          onToggleShowAll={toggleShowAll}
        />
      ))}

      <AddMemberDialog
        open={addTargetSquad != null}
        squad={addTargetSquad}
        users={users}
        members={addTargetSquad ? membersBySquadUuid[addTargetSquad.uuid] ?? [] : []}
        onClose={() => setAddTargetSquad(null)}
        onAdd={(userUuid, role, cap) =>
          onAddMember(addTargetSquad!.uuid, userUuid, role, cap)
        }
      />

      <EditMemberSideSheet
        open={editContext != null}
        squad={editContext?.squad ?? null}
        member={editContext?.member ?? null}
        isPending={pendingMemberMutation}
        onClose={() => setEditContext(null)}
        onSave={(updates) =>
          onUpdateMember(editContext!.squad.uuid, editContext!.member.user.uuid, updates)
        }
        onRemove={() => {
          if (editContext) {
            onRemoveMember(editContext.squad, editContext.member);
            setEditContext(null);
          }
        }}
      />
    </div>
  );
}
