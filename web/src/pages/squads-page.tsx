import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crown,
  Edit2,
  Plus,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  Users2,
} from 'lucide-react';
import { useWorkspaces } from '@/core/hooks/use-workspaces';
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
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Dialog } from '@/ui/primitives/dialog';
import { Avatar } from '@/ui/components/shared/avatar';
import { Badge } from '@/ui/components/shared/badge';

const SQUAD_COLORS = [
  '#6366F1', '#EC4899', '#F59E0B', '#10B981', '#3B82F6',
  '#8B5CF6', '#EF4444', '#14B8A6', '#F97316', '#06B6D4',
];

function roleBadge(role: SquadRole) {
  if (role === SquadRole.Lead) {
    return (
      <Badge tone="bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
        <Crown size={10} /> Lead
      </Badge>
    );
  }
  return (
    <Badge>
      <Shield size={10} /> Member
    </Badge>
  );
}

// ---------------------------------------------------------------------------
// Squad card with expandable member list
// ---------------------------------------------------------------------------

function SquadCard({
  squad,
  users,
  onEdit,
  onDelete,
}: {
  squad: Squad;
  users: User[];
  onEdit: (s: Squad) => void;
  onDelete: (s: Squad) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [addUserUuid, setAddUserUuid] = useState('');
  const [addRole, setAddRole] = useState<SquadRole>(SquadRole.Member);

  const { data: members = [], isLoading } = useSquadMembers(expanded ? squad.uuid : undefined);
  const addMember = useAddSquadMember();
  const updateRole = useUpdateSquadMemberRole();
  const removeMember = useRemoveSquadMember();

  const memberUserIds = new Set(members.map((m) => m.user?.uuid));
  const availableUsers = users.filter((u) => !memberUserIds.has(u.uuid));

  function handleAddMember() {
    if (!addUserUuid) return;
    addMember.mutate(
      { squadUuid: squad.uuid, userUuid: addUserUuid, role: addRole },
      {
        onSuccess: () => {
          setAddUserUuid('');
          setAddRole(SquadRole.Member);
          setShowAddMember(false);
        },
      },
    );
  }

  function handleToggleRole(m: SquadMember) {
    const newRole = m.role === SquadRole.Lead ? SquadRole.Member : SquadRole.Lead;
    updateRole.mutate({ squadUuid: squad.uuid, userUuid: m.user.uuid, role: newRole });
  }

  function handleRemoveMember(m: SquadMember) {
    removeMember.mutate({ squadUuid: squad.uuid, userUuid: m.user.uuid });
  }

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <button
        className="flex w-full items-center gap-4 p-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-700/30"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
      >
        <span className="text-slate-400">
          {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
        </span>
        <div
          className="h-8 w-8 rounded-md flex items-center justify-center text-white text-sm font-bold shrink-0"
          style={{ backgroundColor: squad.color }}
        >
          {squad.name.charAt(0).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
            {squad.name}
          </div>
          {squad.description && (
            <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {squad.description}
            </div>
          )}
        </div>
        {!isLoading && expanded && (
          <Badge>{members.length} member{members.length !== 1 ? 's' : ''}</Badge>
        )}
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button
            onClick={() => onEdit(squad)}
            className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-300"
            aria-label="Edit squad"
          >
            <Edit2 size={14} />
          </button>
          <button
            onClick={() => onDelete(squad)}
            className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
            aria-label="Delete squad"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </button>

      {/* Expanded member list */}
      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/50 p-4 dark:border-slate-700 dark:bg-slate-800/50">
          {isLoading && (
            <div className="text-sm text-slate-500 dark:text-slate-400">Loading members...</div>
          )}

          {!isLoading && members.length === 0 && (
            <div className="text-center text-sm text-slate-400 dark:text-slate-500 py-2">
              No members yet
            </div>
          )}

          {!isLoading && members.length > 0 && (
            <div className="space-y-2">
              {members.map((m) => (
                <div
                  key={m.uuid}
                  className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2 dark:border-slate-600 dark:bg-slate-700/50"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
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
                  <div className="flex items-center gap-2 shrink-0 ml-3">
                    {roleBadge(m.role)}
                    <button
                      onClick={() => handleToggleRole(m)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-600 dark:hover:text-slate-300"
                      title={m.role === SquadRole.Lead ? 'Demote to member' : 'Promote to lead'}
                    >
                      <Crown size={13} />
                    </button>
                    <button
                      onClick={() => handleRemoveMember(m)}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-500 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                      title="Remove from squad"
                    >
                      <UserMinus size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add member inline */}
          {!showAddMember ? (
            <button
              onClick={() => setShowAddMember(true)}
              className="mt-3 flex items-center gap-2 rounded-md px-3 py-2 text-sm text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-brand-900/20"
            >
              <UserPlus size={14} /> Add member
            </button>
          ) : (
            <div className="mt-3 flex flex-wrap items-end gap-2 rounded-md border border-slate-200 bg-white p-3 dark:border-slate-600 dark:bg-slate-700/50">
              <div className="flex-1 min-w-[160px]">
                <label className="mb-1 block text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                  User
                </label>
                <Select value={addUserUuid} onChange={(e) => setAddUserUuid(e.target.value)}>
                  <option value="">Select user...</option>
                  {availableUsers.map((u) => (
                    <option key={u.uuid} value={u.uuid}>
                      {u.firstName} {u.lastName}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-32">
                <label className="mb-1 block text-[11px] font-medium uppercase text-slate-500 dark:text-slate-400">
                  Role
                </label>
                <Select value={addRole} onChange={(e) => setAddRole(e.target.value as SquadRole)}>
                  <option value={SquadRole.Member}>Member</option>
                  <option value={SquadRole.Lead}>Lead</option>
                </Select>
              </div>
              <Button
                size="sm"
                onClick={handleAddMember}
                disabled={!addUserUuid || addMember.isPending}
              >
                Add
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setShowAddMember(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export function SquadsPage() {
  const { data: wsData } = useWorkspaces();
  const workspace = wsData?.items?.[0];

  const { data: squadsData, isLoading } = useSquads(workspace?.uuid);
  const squads = squadsData?.items ?? [];

  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];

  const createSquad = useCreateSquad();
  const updateSquad = useUpdateSquad();
  const deleteSquad = useDeleteSquad();

  const [showCreate, setShowCreate] = useState(false);
  const [editSquad, setEditSquad] = useState<Squad | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Squad | null>(null);

  // Form state
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formColor, setFormColor] = useState(SQUAD_COLORS[0]);

  function openCreate() {
    setFormName('');
    setFormDescription('');
    setFormColor(SQUAD_COLORS[0]);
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
      { onSuccess: () => setShowCreate(false) },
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
      { onSuccess: () => setEditSquad(null) },
    );
  }

  function handleDelete() {
    if (!deleteTarget) return;
    deleteSquad.mutate(deleteTarget.uuid, {
      onSuccess: () => setDeleteTarget(null),
    });
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md bg-brand-500/10 text-brand-400">
            <Users2 size={20} />
          </div>
          <div>
            <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">
              Squads &amp; Teams
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Organize your team into squads
            </p>
          </div>
        </div>
        <Button size="sm" data-cy="new-squad-button" onClick={openCreate}>
          <Plus size={14} /> New Squad
        </Button>
      </div>

      {isLoading && (
        <div className="text-sm text-slate-500 dark:text-slate-400">Loading squads...</div>
      )}

      {!isLoading && squads.length === 0 && (
        <Card className="p-10 text-center">
          <Users2 size={40} className="mx-auto mb-3 text-slate-300 dark:text-slate-600" />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No squads yet. Create your first squad to organize your team.
          </p>
          <Button size="sm" className="mt-4" onClick={openCreate}>
            <Plus size={14} /> Create Squad
          </Button>
        </Card>
      )}

      {/* Squad list */}
      <div className="space-y-3">
        {squads.map((squad) => (
          <SquadCard
            key={squad.uuid}
            squad={squad}
            users={users}
            onEdit={openEdit}
            onDelete={setDeleteTarget}
          />
        ))}
      </div>

      {/* Create dialog */}
      <Dialog open={showCreate} onOpenChange={setShowCreate} title="Create Squad">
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
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Color
            </label>
            <div className="flex gap-2 flex-wrap">
              {SQUAD_COLORS.map((c) => (
                <button
                  key={c}
                  className={`h-7 w-7 rounded-full border-2 transition-all ${
                    formColor === c
                      ? 'border-slate-900 scale-110 dark:border-white'
                      : 'border-transparent hover:border-slate-300 dark:hover:border-slate-500'
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => setFormColor(c)}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleCreate}
              disabled={!formName.trim() || createSquad.isPending}
            >
              Create
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Edit dialog */}
      <Dialog
        open={!!editSquad}
        onOpenChange={(v) => !v && setEditSquad(null)}
        title="Edit Squad"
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
            <label className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Color
            </label>
            <div className="flex gap-2 flex-wrap">
              {SQUAD_COLORS.map((c) => (
                <button
                  key={c}
                  className={`h-7 w-7 rounded-full border-2 transition-all ${
                    formColor === c
                      ? 'border-slate-900 scale-110 dark:border-white'
                      : 'border-transparent hover:border-slate-300 dark:hover:border-slate-500'
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => setFormColor(c)}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setEditSquad(null)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleUpdate}
              disabled={!formName.trim() || updateSquad.isPending}
            >
              Save
            </Button>
          </div>
        </div>
      </Dialog>

      {/* Delete confirmation dialog */}
      <Dialog
        open={!!deleteTarget}
        onOpenChange={(v) => !v && setDeleteTarget(null)}
        title="Delete Squad"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Are you sure you want to delete <strong>{deleteTarget?.name}</strong>? This will remove
            all member associations. This action cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleDelete}
              disabled={deleteSquad.isPending}
            >
              Delete
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
