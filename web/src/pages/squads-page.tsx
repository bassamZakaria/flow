import { useMemo, useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { Button, Card, Dialog, EmptyState, Input, SkeletonTreeTable } from '@/ui/primitives';
import { Icon } from '@/ui/atoms';
import { paletteColors } from '@/ui/tokens';
import { PageHeader } from '@/ui/layouts/page-header';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useWorkspaceMembers } from '@/core/hooks/use-workspaces';
import {
  useSquadTree,
  useCreateSquad,
  useUpdateSquad,
  useReparentSquad,
  useDeleteSquad,
  useAddSquadMember,
  useUpdateSquadMemberRole,
  useUpdateMemberCapacity,
  useRemoveSquadMember,
} from '@/core/hooks/use-squads';
import { SquadMember, SquadRole, SquadTreeNode } from '@/core/types/domain';
import { SquadTreeTable } from '@/ui/composites/squads/squad-tree-table';
import { squadsApi } from '@/core/api/endpoints/squads.api';
import { useToast } from '@/ui/composites/shared/toast';

const SQUAD_COLORS = paletteColors;

export function SquadsPage() {
  const { workspace } = useCurrentWorkspace();
  const toast = useToast();

  const { data: treeData, isLoading } = useSquadTree(workspace?.uuid);
  const squads = useMemo<SquadTreeNode[]>(() => treeData?.items ?? [], [treeData]);

  const { data: wsMembers } = useWorkspaceMembers(workspace?.uuid);
  const users = useMemo(() => (wsMembers ?? []).map((m) => m.user), [wsMembers]);

  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const expandedUuids = useMemo(() => Array.from(expanded), [expanded]);
  const memberQueries = useQueries({
    queries: expandedUuids.map((uuid) => ({
      queryKey: ['squad-members', uuid],
      queryFn: () => squadsApi.listMembers(uuid),
    })),
  });

  const membersBySquadUuid = useMemo(() => {
    const out: Record<string, SquadMember[] | undefined> = {};
    expandedUuids.forEach((uuid, i) => {
      out[uuid] = memberQueries[i]?.data;
    });
    return out;
  }, [expandedUuids, memberQueries]);

  const membersLoadingSet = useMemo(() => {
    const s = new Set<string>();
    expandedUuids.forEach((uuid, i) => {
      if (memberQueries[i]?.isLoading) s.add(uuid);
    });
    return s;
  }, [expandedUuids, memberQueries]);

  const membersErroredSet = useMemo(() => {
    const s = new Set<string>();
    expandedUuids.forEach((uuid, i) => {
      if (memberQueries[i]?.isError) s.add(uuid);
    });
    return s;
  }, [expandedUuids, memberQueries]);

  const filteredSquads = useMemo<SquadTreeNode[]>(() => {
    if (!searchQuery.trim()) return squads;
    const q = searchQuery.toLowerCase();
    return squads.filter(
      (s) =>
        s.name.toLowerCase().includes(q) || (s.description ?? '').toLowerCase().includes(q),
    );
  }, [squads, searchQuery]);

  const createSquad = useCreateSquad();
  const updateSquad = useUpdateSquad();
  const reparentSquad = useReparentSquad();
  const deleteSquad = useDeleteSquad();
  const addMember = useAddSquadMember();
  const updateMemberRole = useUpdateSquadMemberRole();
  const updateMemberCapacity = useUpdateMemberCapacity();
  const removeMember = useRemoveSquadMember();

  const [pendingSquadUuid, setPendingSquadUuid] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formColor, setFormColor] = useState<string>(SQUAD_COLORS[0]);

  const [deleteTarget, setDeleteTarget] = useState<SquadTreeNode | null>(null);

  function openCreate() {
    setFormName('');
    setFormDescription('');
    setFormColor(SQUAD_COLORS[Math.floor(Math.random() * SQUAD_COLORS.length)]);
    setShowCreate(true);
  }

  function toggleExpand(squadUuid: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(squadUuid)) next.delete(squadUuid);
      else next.add(squadUuid);
      return next;
    });
  }

  function handleCreate() {
    if (!formName.trim() || !workspace) return;
    createSquad.mutate(
      {
        name: formName.trim(),
        description: formDescription.trim() || undefined,
        color: formColor,
        workspaceUuid: workspace.uuid,
      },
      {
        onSuccess: () => {
          toast.success(`Squad "${formName.trim()}" created`);
          setShowCreate(false);
        },
        onError: () => toast.error('Failed to create squad'),
      },
    );
  }

  function handleRename(uuid: string, name: string) {
    setPendingSquadUuid(uuid);
    updateSquad.mutate(
      { uuid, name },
      {
        onSuccess: () => toast.success('Squad renamed'),
        onError: () => toast.error('Failed to rename squad'),
        onSettled: () => setPendingSquadUuid(null),
      },
    );
  }

  function handleMove(uuid: string, parentUuid: string | null) {
    setPendingSquadUuid(uuid);
    reparentSquad.mutate(
      { uuid, parentUuid },
      {
        onSuccess: () => toast.success('Squad moved'),
        onError: (err: unknown) => {
          const message = err instanceof Error ? err.message : 'Failed to move squad';
          toast.error(message);
        },
        onSettled: () => setPendingSquadUuid(null),
      },
    );
  }

  function handleDelete() {
    if (!deleteTarget) return;
    deleteSquad.mutate(deleteTarget.uuid, {
      onSuccess: () => {
        toast.success(`"${deleteTarget.name}" deleted`);
        setDeleteTarget(null);
      },
      onError: () => toast.error('Failed to delete squad'),
    });
  }

  async function handleAddMember(squadUuid: string, userUuid: string) {
    try {
      await addMember.mutateAsync({ squadUuid, userUuid });
      toast.success('Member added');
    } catch {
      toast.error('Failed to add member');
      throw new Error('add-member-failed');
    }
  }

  async function handleUpdateMember(
    squadUuid: string,
    userUuid: string,
    updates: { role: SquadRole; capacityPercent: number },
  ) {
    try {
      await Promise.all([
        updateMemberRole.mutateAsync({ squadUuid, userUuid, role: updates.role }),
        updateMemberCapacity.mutateAsync({
          squadUuid,
          userUuid,
          capacityPercent: updates.capacityPercent,
        }),
      ]);
      toast.success('Member updated');
    } catch {
      toast.error('Failed to update member');
      throw new Error('update-member-failed');
    }
  }

  function handleRemoveMember(squad: SquadTreeNode, member: SquadMember) {
    const captured = {
      squadUuid: squad.uuid,
      userUuid: member.user.uuid,
      role: member.role,
      capacityPercent: member.capacityPercent,
    };
    removeMember.mutate(
      { squadUuid: captured.squadUuid, userUuid: captured.userUuid },
      {
        onSuccess: () => {
          toast.success(`${member.user.firstName} removed from ${squad.name}`, {
            label: 'Undo',
            onClick: () => {
              addMember.mutate(captured, {
                onSuccess: () => toast.success(`${member.user.firstName} restored`),
                onError: () => toast.error('Failed to restore member'),
              });
            },
          });
        },
        onError: () => toast.error('Failed to remove member'),
      },
    );
  }

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <PageHeader
        breadcrumbs={[{ label: 'Squads' }]}
        subtitle="Organize your team into squads — rename, reparent, and manage members in one place."
        primaryAction={
          squads.length > 0 ? (
            <Button size="sm" data-cy="new-squad-button" onClick={openCreate}>
              <Icon name="Plus" size="sm" /> New Squad
            </Button>
          ) : undefined
        }
      />

      {squads.length > 0 && (
        <div className="relative">
          <Icon
            name="Search"
            size="sm"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500"
          />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search squads…"
            className="h-9 pl-9"
            data-cy="squad-search"
          />
        </div>
      )}

      {isLoading && <SkeletonTreeTable rows={6} />}

      {!isLoading && squads.length === 0 && (
        <EmptyState
          icon="Users2"
          title="No squads yet"
          description="Create your first squad to organize your team. You can add members, set leads, and reparent squads inline."
          action={
            <Button size="sm" onClick={openCreate}>
              <Icon name="Plus" size="sm" /> Create Squad
            </Button>
          }
        />
      )}

      {!isLoading && squads.length > 0 && filteredSquads.length === 0 && (
        <Card className="p-6 text-center">
          <Icon name="Search" size="md" className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No squads match "{searchQuery}".
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSearchQuery('')}
            className="mt-2"
          >
            Clear search
          </Button>
        </Card>
      )}

      {!isLoading && filteredSquads.length > 0 && (
        <SquadTreeTable
          squads={filteredSquads}
          allSquads={squads}
          users={users}
          membersBySquadUuid={membersBySquadUuid}
          membersLoadingSet={membersLoadingSet}
          membersErroredSet={membersErroredSet}
          expanded={expanded}
          pendingSquadUuid={pendingSquadUuid}
          pendingMemberMutation={
            updateMemberRole.isPending ||
            updateMemberCapacity.isPending ||
            removeMember.isPending
          }
          onToggleExpand={toggleExpand}
          onRename={handleRename}
          onMove={handleMove}
          onDelete={(s) => setDeleteTarget(s)}
          onAddMember={handleAddMember}
          onUpdateMember={handleUpdateMember}
          onRemoveMember={handleRemoveMember}
          onRetryMembers={(uuid) => {
            const i = expandedUuids.indexOf(uuid);
            if (i >= 0) memberQueries[i].refetch();
          }}
        />
      )}

      {squads.length > 0 && (
        <p className="text-center text-xs text-slate-400 dark:text-slate-500">
          {squads.length} {squads.length === 1 ? 'squad' : 'squads'} total
        </p>
      )}

      <Dialog
        open={showCreate}
        onOpenChange={setShowCreate}
        title="Create Squad"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={!formName.trim() || createSquad.isPending}>
              {createSquad.isPending ? 'Creating…' : 'Create'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Name
            </label>
            <Input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="e.g. Design Squad, Backend Team"
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <Input
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="What does this squad work on?"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Color
            </label>
            <div className="flex flex-wrap gap-2">
              {SQUAD_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`h-8 w-8 rounded-full border-2 transition-all ${
                    formColor === c
                      ? 'scale-110 border-slate-900 dark:border-white'
                      : 'border-transparent hover:border-slate-300 dark:hover:border-slate-500'
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => setFormColor(c)}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Squad"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleteSquad.isPending}>
              {deleteSquad.isPending ? 'Deleting…' : 'Delete Squad'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Delete <strong>{deleteTarget?.name}</strong>? Member associations will be removed.
          Children, if any, are detached to the top level. This cannot be undone.
        </p>
      </Dialog>
    </div>
  );
}
