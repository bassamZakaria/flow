import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { Users2 } from 'lucide-react';
import { Icon } from '@/ui/atoms';
import { SquadTreeView } from '@/ui/composites/squads/squad-tree-view';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useUsers } from '@/core/hooks/use-users';
import {
  useSquads,
  useSquadMembers,
  useCreateSquad,
  useUpdateSquad,
  useDeleteSquad,
  useAddSquadMember,
  useUpdateSquadMemberRole,
  useRemoveSquadMember,
} from '@/core/hooks/use-squads';
import { Squad, SquadMember, SquadRole, User } from '@/core/types/domain';
import { Card, Button, Input, Select, Dialog, Avatar, Badge, EmptyState, Skeleton } from '@/ui/primitives';
import { useToast } from '@/ui/composites/shared/toast';
import { PageHeader } from '@/ui/layouts/page-header';

const SQUAD_COLORS = [
  '#6366F1', '#EC4899', '#F59E0B', '#10B981', '#3B82F6',
  '#8B5CF6', '#EF4444', '#14B8A6', '#F97316', '#06B6D4',
];

function compareUsers(a: User, b: User) {
  const aFull = `${a.firstName} ${a.lastName}`.toLowerCase();
  const bFull = `${b.firstName} ${b.lastName}`.toLowerCase();
  return aFull.localeCompare(bFull);
}

function MemberMultiSelect({
  users,
  selectedUuids,
  onChange,
}: {
  users: User[];
  selectedUuids: string[];
  onChange: (uuids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) requestAnimationFrame(() => inputRef.current?.focus());
    else setQuery('');
  }, [open]);

  const selectedSet = useMemo(() => new Set(selectedUuids), [selectedUuids]);
  const selectedUsers = useMemo(
    () => users.filter((u) => selectedSet.has(u.uuid)).sort(compareUsers),
    [users, selectedSet],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = q
      ? users.filter((u) => {
          const full = `${u.firstName} ${u.lastName}`.toLowerCase();
          return full.includes(q) || u.email.toLowerCase().includes(q);
        })
      : users;
    return [...base].sort(compareUsers);
  }, [users, query]);

  function toggle(uuid: string) {
    if (selectedSet.has(uuid)) {
      onChange(selectedUuids.filter((u) => u !== uuid));
    } else {
      onChange([...selectedUuids, uuid]);
    }
  }

  function remove(uuid: string) {
    onChange(selectedUuids.filter((u) => u !== uuid));
  }

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[200px]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[2rem] w-full flex-wrap items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-left text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-700"
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {selectedUsers.length === 0 && (
          <span className="text-slate-400 dark:text-slate-500">Select users...</span>
        )}
        {selectedUsers.map((u) => (
          <span
            key={u.uuid}
            className="inline-flex items-center gap-1 rounded bg-slate-100 py-0.5 pl-0.5 pr-1.5 text-xs text-slate-700 dark:bg-slate-600 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
            <span className="truncate max-w-[120px]">
              {u.firstName} {u.lastName}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                remove(u.uuid);
              }}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-500 dark:hover:text-white"
              aria-label={`Remove ${u.firstName} ${u.lastName}`}
            >
              <Icon name="X" size={10} />
            </button>
          </span>
        ))}
        <span className="ml-auto pl-1 text-slate-400 dark:text-slate-500">
          <Icon name={open ? 'ChevronUp' : 'ChevronDown'} size={12} />
        </span>
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-72 overflow-hidden rounded-md border border-slate-200 bg-white shadow-lg dark:border-slate-600 dark:bg-slate-800">
          <div className="border-b border-slate-100 p-2 dark:border-slate-700">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search users..."
              className="h-7 w-full rounded border border-slate-200 bg-white px-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100"
            />
          </div>
          <div className="max-h-56 overflow-y-auto py-1" role="listbox">
            {matches.length === 0 && (
              <div className="px-3 py-4 text-center text-xs text-slate-400 dark:text-slate-500">
                {users.length === 0 ? 'No users available' : 'No users match your search'}
              </div>
            )}
            {matches.map((u) => {
              const checked = selectedSet.has(u.uuid);
              return (
                <button
                  key={u.uuid}
                  type="button"
                  onClick={() => toggle(u.uuid)}
                  role="option"
                  aria-selected={checked}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700/60"
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded border ${
                      checked
                        ? 'border-brand bg-brand text-white'
                        : 'border-slate-300 dark:border-slate-500'
                    }`}
                  >
                    {checked && <Icon name="Check" size={10} />}
                  </span>
                  <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatarUrl} size="sm" />
                  <span className="min-w-0 flex-1 truncate">
                    {u.firstName} {u.lastName}
                  </span>
                  <span className="truncate text-[10px] text-slate-400 dark:text-slate-500">
                    {u.email}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function roleBadge(role: SquadRole) {
  if (role === SquadRole.Lead) {
    return (
      <Badge tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
        <Icon name="Crown" size={10} /> Lead
      </Badge>
    );
  }
  return (
    <Badge>
      <Icon name="Shield" size={10} /> Member
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Squad card with expandable member list
// ---------------------------------------------------------------------------

function SquadCard({
  squad,
  squads,
  users,
  onEdit,
  onDelete,
}: {
  squad: Squad;
  squads: Squad[];
  users: User[];
  onEdit: (s: Squad) => void;
  onDelete: (s: Squad) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [addUserUuids, setAddUserUuids] = useState<string[]>([]);
  const [addRole, setAddRole] = useState<SquadRole>(SquadRole.Member);
  const [addProgress, setAddProgress] = useState<{ current: number; total: number } | null>(null);
  const [moveTarget, setMoveTarget] = useState<{ member: SquadMember; open: boolean } | null>(null);
  const [moveToSquadUuid, setMoveToSquadUuid] = useState('');
  const [memberSearch, setMemberSearch] = useState('');

  const toast = useToast();
  const { data: members = [], isLoading } = useSquadMembers(expanded ? squad.uuid : undefined);
  const addMember = useAddSquadMember();
  const updateRole = useUpdateSquadMemberRole();
  const removeMember = useRemoveSquadMember();

  const otherSquads = squads.filter((s) => s.uuid !== squad.uuid);
  const memberUserIds = new Set(members.map((m) => m.user?.uuid));
  const availableUsers = useMemo(
    () => users.filter((u) => !memberUserIds.has(u.uuid)).sort(compareUsers),
    [users, memberUserIds],
  );

  const sortedMembers = useMemo(
    () => [...members].sort((a, b) => compareUsers(a.user, b.user)),
    [members],
  );

  const filteredMembers = useMemo(() => {
    if (!memberSearch.trim()) return sortedMembers;
    const q = memberSearch.toLowerCase();
    return sortedMembers.filter(
      (m) =>
        m.user.firstName.toLowerCase().includes(q) ||
        m.user.lastName.toLowerCase().includes(q) ||
        m.user.email.toLowerCase().includes(q),
    );
  }, [sortedMembers, memberSearch]);

  const leadCount = members.filter((m) => m.role === SquadRole.Lead).length;

  async function handleAddMember() {
    if (addUserUuids.length === 0) return;
    const total = addUserUuids.length;
    const failures: string[] = [];
    let succeeded = 0;

    for (let i = 0; i < addUserUuids.length; i++) {
      const uuid = addUserUuids[i];
      const user = users.find((u) => u.uuid === uuid);
      const label = user ? `${user.firstName} ${user.lastName}`.trim() : 'member';
      setAddProgress({ current: i + 1, total });
      try {
        await addMember.mutateAsync({ squadUuid: squad.uuid, userUuid: uuid, role: addRole });
        succeeded += 1;
      } catch {
        failures.push(label);
      }
    }

    setAddProgress(null);

    if (succeeded > 0) {
      toast.success(
        succeeded === 1
          ? `1 member added to ${squad.name}`
          : `${succeeded} members added to ${squad.name}`,
      );
    }
    if (failures.length > 0) {
      toast.error(`Failed to add: ${failures.join(', ')}`);
    }

    if (failures.length === 0) {
      setAddUserUuids([]);
      setAddRole(SquadRole.Member);
      setShowAddMember(false);
    } else {
      setAddUserUuids(
        addUserUuids.filter((uuid) => {
          const user = users.find((u) => u.uuid === uuid);
          const label = user ? `${user.firstName} ${user.lastName}`.trim() : 'member';
          return failures.includes(label);
        }),
      );
    }
  }

  function handleToggleRole(m: SquadMember) {
    const newRole = m.role === SquadRole.Lead ? SquadRole.Member : SquadRole.Lead;
    updateRole.mutate(
      { squadUuid: squad.uuid, userUuid: m.user.uuid, role: newRole },
      {
        onSuccess: () =>
          toast.success(`${m.user.firstName} is now ${newRole === SquadRole.Lead ? 'a lead' : 'a member'}`),
        onError: () => toast.error('Failed to update role'),
      },
    );
  }

  function handleRemoveMember(m: SquadMember) {
    removeMember.mutate(
      { squadUuid: squad.uuid, userUuid: m.user.uuid },
      {
        onSuccess: () => toast.success(`${m.user.firstName} removed from ${squad.name}`),
        onError: () => toast.error('Failed to remove member'),
      },
    );
  }

  const handleMoveMember = useCallback(
    (m: SquadMember) => {
      if (!moveToSquadUuid) return;
      const targetSquad = squads.find((s) => s.uuid === moveToSquadUuid);
      removeMember.mutate(
        { squadUuid: squad.uuid, userUuid: m.user.uuid },
        {
          onSuccess: () => {
            addMember.mutate(
              { squadUuid: moveToSquadUuid, userUuid: m.user.uuid, role: m.role },
              {
                onSuccess: () => {
                  toast.success(`${m.user.firstName} moved to ${targetSquad?.name ?? 'squad'}`);
                  setMoveTarget(null);
                  setMoveToSquadUuid('');
                },
                onError: () => toast.error('Removed from squad but failed to add to target'),
              },
            );
          },
          onError: () => toast.error('Failed to move member'),
        },
      );
    },
    [moveToSquadUuid, squad, squads, removeMember, addMember, toast],
  );

  return (
    <Card className="overflow-hidden transition-shadow hover:shadow-md">
      {/* Header */}
      <button
        className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/30"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className="text-slate-400 dark:text-slate-500">
          {expanded ? <Icon name="ChevronDown" size={16} /> : <Icon name="ChevronRight" size={16} />}
        </span>
        <div
          className="h-9 w-9 rounded-lg flex items-center justify-center text-white text-sm font-bold shrink-0 shadow-sm"
          style={{ backgroundColor: squad.color }}
        >
          {squad.name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {squad.name}
          </div>
          {squad.description && (
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {squad.description}
            </div>
          )}
        </div>

        {/* Stats badges — always visible */}
        <div className="flex items-center gap-2 shrink-0">
          {expanded && leadCount > 0 && (
            <Badge tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
              <Icon name="Crown" size={10} /> {leadCount} {leadCount === 1 ? 'lead' : 'leads'}
            </Badge>
          )}
          {expanded && (
            <Badge>
              <Icon name="Users2" size={10} /> {members.length}
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onEdit(squad)}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300 transition-colors dark:text-slate-500"
            aria-label="Edit squad"
          >
            <Icon name="Edit2" size={14} />
          </button>
          <button
            onClick={() => onDelete(squad)}
            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400 transition-colors dark:text-slate-500"
            aria-label="Delete squad"
          >
            <Icon name="Trash2" size={14} />
          </button>
        </div>
      </button>

      {/* Expanded member list */}
      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/50">
          {/* Search + Add bar */}
          <div className="flex items-center gap-2 px-4 pt-3 pb-2">
            {members.length > 3 && (
              <div className="relative flex-1 max-w-xs">
                <Icon name="Search" size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
                <input
                  type="text"
                  value={memberSearch}
                  onChange={(e) => setMemberSearch(e.target.value)}
                  placeholder="Filter members..."
                  className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-3 text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-600 dark:bg-slate-700 dark:text-slate-100 dark:placeholder:text-slate-500"
                />
              </div>
            )}
            <div className="flex-1" />
            {!showAddMember && (
              <button
                onClick={() => setShowAddMember(true)}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-900/20 transition-colors"
              >
                <Icon name="UserPlus" size={13} /> Add member
              </button>
            )}
          </div>

          <div className="px-4 pb-3">
            {isLoading && (
              <div className="space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 rounded-md border border-slate-200 bg-white px-3 py-2.5 dark:border-slate-600 dark:bg-slate-700/50">
                    <Skeleton className="h-6 w-6 rounded-full" />
                    <div className="flex-1 space-y-1.5">
                      <Skeleton className="h-3 w-28" />
                      <Skeleton className="h-2.5 w-40" />
                    </div>
                    <Skeleton className="h-5 w-16 rounded-md" />
                  </div>
                ))}
              </div>
            )}

            {!isLoading && members.length === 0 && (
              <div className="text-center py-6">
                <Icon name="Users2" size={28} className="mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                <p className="text-sm text-slate-400 dark:text-slate-500">No members yet</p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                  Add team members to this squad
                </p>
              </div>
            )}

            {!isLoading && filteredMembers.length > 0 && (
              <div className="space-y-1.5">
                {filteredMembers.map((m) => (
                  <div
                    key={m.uuid}
                    className="group flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2.5 transition-colors hover:border-slate-300 dark:border-slate-600 dark:bg-slate-700/50 dark:hover:border-slate-500"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <Icon name="GripVertical" size={14} className="text-slate-300 dark:text-slate-600 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity cursor-grab" />
                      <Avatar
                        name={`${m.user.firstName} ${m.user.lastName}`}
                        src={m.user.avatarUrl}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                          {m.user.firstName} {m.user.lastName}
                        </div>
                        <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {m.user.email}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 ml-3">
                      {roleBadge(m.role)}
                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => handleToggleRole(m)}
                          className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-600 dark:hover:text-amber-400 transition-colors dark:text-slate-500"
                          title={m.role === SquadRole.Lead ? 'Demote to member' : 'Promote to lead'}
                        >
                          <Icon name="Crown" size={13} />
                        </button>
                        {otherSquads.length > 0 && (
                          <button
                            onClick={() => {
                              setMoveTarget({ member: m, open: true });
                              setMoveToSquadUuid('');
                            }}
                            className="rounded p-1.5 text-slate-400 hover:bg-blue-50 hover:text-blue-500 dark:hover:bg-blue-900/20 dark:hover:text-blue-400 transition-colors dark:text-slate-500"
                            title="Move to another squad"
                          >
                            <Icon name="ArrowRightLeft" size={13} />
                          </button>
                        )}
                        <button
                          onClick={() => handleRemoveMember(m)}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400 transition-colors dark:text-slate-500"
                          title="Remove from squad"
                        >
                          <Icon name="UserMinus" size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isLoading && memberSearch && filteredMembers.length === 0 && members.length > 0 && (
              <div className="text-center py-4 text-sm text-slate-400 dark:text-slate-500">
                No members match "{memberSearch}"
              </div>
            )}

            {/* Add member inline */}
            {showAddMember && (
              <div className="mt-3 rounded-lg border border-brand-200 bg-brand-50/50 p-3 dark:border-brand-800/50 dark:bg-brand-900/10">
                <div className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Add new members
                </div>
                <div className="flex flex-wrap items-start gap-2">
                  <MemberMultiSelect
                    users={availableUsers}
                    selectedUuids={addUserUuids}
                    onChange={setAddUserUuids}
                  />
                  <div className="w-28">
                    <Select value={addRole} onChange={(e) => setAddRole(e.target.value as SquadRole)} className="h-8 text-xs">
                      <option value={SquadRole.Member}>Member</option>
                      <option value={SquadRole.Lead}>Lead</option>
                    </Select>
                  </div>
                  <Button
                    size="sm"
                    onClick={handleAddMember}
                    disabled={addUserUuids.length === 0 || addProgress !== null}
                    className="h-8 whitespace-nowrap shrink-0"
                  >
                    {addProgress
                      ? `Adding ${addProgress.current} of ${addProgress.total}…`
                      : addUserUuids.length > 1
                        ? `Add ${addUserUuids.length}`
                        : 'Add'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setShowAddMember(false);
                      setAddUserUuids([]);
                    }}
                    disabled={addProgress !== null}
                    className="h-8 shrink-0"
                  >
                    Cancel
                  </Button>
                </div>
                {availableUsers.length === 0 && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                    All users are already in this squad.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Move member dialog */}
      {moveTarget?.open && (
        <Dialog
          open={true}
          onOpenChange={() => setMoveTarget(null)}
          title="Move Member"
          footer={
            <>
              <Button variant="ghost" onClick={() => setMoveTarget(null)}>
                Cancel
              </Button>
              <Button
                onClick={() => handleMoveMember(moveTarget.member)}
                disabled={!moveToSquadUuid || removeMember.isPending || addMember.isPending}
              >
                {removeMember.isPending || addMember.isPending ? 'Moving...' : 'Move Member'}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
              <Avatar
                name={`${moveTarget.member.user.firstName} ${moveTarget.member.user.lastName}`}
                src={moveTarget.member.user.avatarUrl}
                size="md"
              />
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-white">
                  {moveTarget.member.user.firstName} {moveTarget.member.user.lastName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {moveTarget.member.user.email}
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="h-5 w-5 rounded flex items-center justify-center text-white text-[10px] font-bold"
                  style={{ backgroundColor: squad.color }}
                >
                  {squad.name.charAt(0)}
                </div>
                <span className="text-sm text-slate-600 dark:text-slate-400">{squad.name}</span>
                <Icon name="ArrowRightLeft" size={14} className="text-slate-400 mx-1 dark:text-slate-500" />
                <span className="text-sm font-medium text-slate-900 dark:text-white">
                  {moveToSquadUuid
                    ? otherSquads.find((s) => s.uuid === moveToSquadUuid)?.name
                    : '...'}
                </span>
              </div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                Move to squad
              </label>
              <div className="space-y-1.5">
                {otherSquads.map((s) => (
                  <button
                    key={s.uuid}
                    onClick={() => setMoveToSquadUuid(s.uuid)}
                    className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-all ${
                      moveToSquadUuid === s.uuid
                        ? 'border-brand bg-brand-50 ring-1 ring-brand dark:bg-brand-900/20 dark:border-brand-400'
                        : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:border-slate-600 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div
                      className="h-7 w-7 rounded-md flex items-center justify-center text-white text-xs font-bold shrink-0"
                      style={{ backgroundColor: s.color }}
                    >
                      {s.name.charAt(0)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-white truncate">
                        {s.name}
                      </div>
                      {s.description && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {s.description}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </div>

          </div>
        </Dialog>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function SquadsPage() {
  const { workspace } = useCurrentWorkspace();

  const { data: squadsData, isLoading } = useSquads(workspace?.uuid);
  const squads = squadsData?.items ?? [];

  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const createSquad = useCreateSquad();
  const updateSquad = useUpdateSquad();
  const deleteSquad = useDeleteSquad();
  const toast = useToast();

  const [showCreate, setShowCreate] = useState(false);
  const [editSquad, setEditSquad] = useState<Squad | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Squad | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'list' | 'mindmap'>('list');

  // Form state
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formColor, setFormColor] = useState(SQUAD_COLORS[0]);

  const filteredSquads = useMemo(() => {
    if (!searchQuery.trim()) return squads;
    const q = searchQuery.toLowerCase();
    return squads.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.description?.toLowerCase().includes(q),
    );
  }, [squads, searchQuery]);

  function openCreate() {
    setFormName('');
    setFormDescription('');
    setFormColor(SQUAD_COLORS[Math.floor(Math.random() * SQUAD_COLORS.length)]);
    setShowCreate(true);
  }

  function openEdit(squad: Squad) {
    setFormName(squad.name);
    setFormDescription(squad.description ?? '');
    setFormColor(squad.color);
    setEditSquad(squad);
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

  function handleUpdate() {
    if (!editSquad || !formName.trim()) return;
    updateSquad.mutate(
      {
        uuid: editSquad.uuid,
        name: formName.trim(),
        description: formDescription.trim() || undefined,
        color: formColor,
      },
      {
        onSuccess: () => {
          toast.success('Squad updated');
          setEditSquad(null);
        },
        onError: () => toast.error('Failed to update squad'),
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: 'Squads' }]}
        subtitle="Organize your team into squads — move members easily between them"
        primaryAction={
          squads.length > 0 ? (
            <Button size="sm" data-cy="new-squad-button" onClick={openCreate}>
              <Icon name="Plus" size={14} /> New Squad
            </Button>
          ) : undefined
        }
      />

      {/* View toggle */}
      {squads.length > 0 && (
        <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-800 w-fit">
          <button
            onClick={() => setViewMode('list')}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              viewMode === 'list'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
            aria-pressed={viewMode === 'list'}
          >
            <Icon name="List" size={13} /> List
          </button>
          <button
            onClick={() => setViewMode('mindmap')}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors ${
              viewMode === 'mindmap'
                ? 'bg-slate-100 text-slate-900 dark:bg-slate-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
            aria-pressed={viewMode === 'mindmap'}
            data-cy="squads-mindmap-toggle"
          >
            <Icon name="Network" size={13} /> Mindmap
          </button>
        </div>
      )}

      {/* Search bar (only if squads exist and list view) */}
      {squads.length > 0 && viewMode === 'list' && (
        <div className="relative">
          <Icon name="Search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search squads..."
            className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-10 pr-4 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-brand dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="p-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-4 w-4" />
                <Skeleton className="h-9 w-9 rounded-lg" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="h-3 w-64" />
                </div>
                <Skeleton className="h-6 w-16 rounded-md" />
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Empty state */}
      {!isLoading && squads.length === 0 && (
        <EmptyState
          icon={Users2}
          title="No squads yet"
          description="Create your first squad to organize your team. You can add members, set leads, and easily move people between squads."
          action={
            <Button size="sm" onClick={openCreate}>
              <Icon name="Plus" size={14} /> Create Squad
            </Button>
          }
        />
      )}

      {/* Mindmap view */}
      {!isLoading && squads.length > 0 && viewMode === 'mindmap' && workspace && (
        <SquadTreeView
          workspaceUuid={workspace.uuid}
          workspaceName={workspace.name ?? 'Workspace'}
        />
      )}

      {/* No search results */}
      {!isLoading && squads.length > 0 && viewMode === 'list' && filteredSquads.length === 0 && (
        <div className="text-center py-10">
          <Icon name="Search" size={32} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No squads match "{searchQuery}"
          </p>
          <button
            onClick={() => setSearchQuery('')}
            className="mt-2 text-sm text-brand-500 hover:text-brand-600 dark:text-brand-400 dark:hover:text-brand-300"
          >
            Clear search
          </button>
        </div>
      )}

      {/* Squad list */}
      {viewMode === 'list' && (
      <div className="space-y-3">
        {filteredSquads.map((squad) => (
          <SquadCard
            key={squad.uuid}
            squad={squad}
            squads={squads}
            users={users}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
          />
        ))}
      </div>
      )}

      {/* Squad count footer */}
      {squads.length > 0 && (
        <div className="text-center text-xs text-slate-400 dark:text-slate-500">
          {squads.length} {squads.length === 1 ? 'squad' : 'squads'} total
        </div>
      )}

      {/* Create dialog */}
      <Dialog
        open={showCreate}
        onOpenChange={setShowCreate}
        title="Create Squad"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button onClick={handleCreate} disabled={!formName.trim() || createSquad.isPending}>
              {createSquad.isPending ? 'Creating...' : 'Create'}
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
            <div className="flex gap-2 flex-wrap">
              {SQUAD_COLORS.map((c) => (
                <button
                  key={c}
                  className={`h-8 w-8 rounded-full border-2 transition-all ${
                    formColor === c
                      ? 'border-slate-900 scale-110 ring-2 ring-offset-2 ring-slate-400 dark:border-white dark:ring-slate-600 dark:ring-offset-slate-800'
                      : 'border-transparent hover:border-slate-300 hover:scale-105 dark:hover:border-slate-500'
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => setFormColor(c)}
                  aria-label={`Color ${c}`}
                  type="button"
                />
              ))}
            </div>
          </div>

          {/* Preview */}
          {formName.trim() && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">Preview</div>
              <div className="flex items-center gap-3">
                <div
                  className="h-9 w-9 rounded-lg flex items-center justify-center text-white text-sm font-bold"
                  style={{ backgroundColor: formColor }}
                >
                  {formName.trim().charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {formName.trim()}
                  </div>
                  {formDescription.trim() && (
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {formDescription.trim()}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      </Dialog>

      {/* Edit dialog */}
      <Dialog
        open={!!editSquad}
        onOpenChange={(v) => !v && setEditSquad(null)}
        title="Edit Squad"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditSquad(null)}>Cancel</Button>
            <Button onClick={handleUpdate} disabled={!formName.trim() || updateSquad.isPending}>
              {updateSquad.isPending ? 'Saving...' : 'Save'}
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
              autoFocus
              onKeyDown={(e) => e.key === 'Enter' && handleUpdate()}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Description
            </label>
            <Input
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Color
            </label>
            <div className="flex gap-2 flex-wrap">
              {SQUAD_COLORS.map((c) => (
                <button
                  key={c}
                  className={`h-8 w-8 rounded-full border-2 transition-all ${
                    formColor === c
                      ? 'border-slate-900 scale-110 ring-2 ring-offset-2 ring-slate-400 dark:border-white dark:ring-slate-600 dark:ring-offset-slate-800'
                      : 'border-transparent hover:border-slate-300 hover:scale-105 dark:hover:border-slate-500'
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => setFormColor(c)}
                  aria-label={`Color ${c}`}
                  type="button"
                />
              ))}
            </div>
          </div>
        </div>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Squad"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleDelete} disabled={deleteSquad.isPending}>
              {deleteSquad.isPending ? 'Deleting...' : 'Delete Squad'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 p-3 dark:border-red-800/50 dark:bg-red-900/10">
            <div
              className="h-8 w-8 rounded-md flex items-center justify-center text-white text-sm font-bold shrink-0"
              style={{ backgroundColor: deleteTarget?.color }}
            >
              {deleteTarget?.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                {deleteTarget?.name}
              </div>
              {deleteTarget?.description && (
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  {deleteTarget.description}
                </div>
              )}
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to delete this squad? All member associations will be removed. This
            action cannot be undone.
          </p>
        </div>
      </Dialog>
    </div>
  );
}
