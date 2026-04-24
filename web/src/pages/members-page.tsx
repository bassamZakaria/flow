import { useState } from 'react';
import { Plus, Shield, Trash2, Users } from 'lucide-react';
import { PageHeader } from '@/ui/layouts/page-header';
import { EmptyState } from '@/ui/components/shared/empty-state';
import {
  useWorkspaceMembers,
  useAddWorkspaceMember,
  useUpdateWorkspaceMemberRole,
  useRemoveWorkspaceMember,
} from '@/core/hooks/use-workspaces';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useUsers } from '@/core/hooks/use-users';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import { PermissionKey } from '@/core/types/permission';
import { WorkspaceMember } from '@/core/types/domain';
import { Card } from '@/ui/primitives/card';
import { Button } from '@/ui/primitives/button';
import { Input, Select } from '@/ui/primitives/input';
import { Avatar } from '@/ui/components/shared/avatar';
import { Badge } from '@/ui/components/shared/badge';
import { Skeleton } from '@/ui/components/shared/skeleton';
import { humanizeStatus } from '@/core/utils/formatters';

const ROLE_COLORS: Record<string, string> = {
  OWNER: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  ADMIN: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  MEMBER: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
};

export function MembersPage() {
  const { workspace } = useCurrentWorkspace();
  const { user } = useAuth();

  const { data: members, isLoading } = useWorkspaceMembers(workspace?.uuid);
  const { data: usersData } = useUsers();
  const users = usersData?.items ?? [];
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canInvite = can(PermissionKey.MembersInvite);

  const addMember = useAddWorkspaceMember();
  const updateRole = useUpdateWorkspaceMemberRole();
  const removeMember = useRemoveWorkspaceMember();

  const [showAdd, setShowAdd] = useState(false);
  const [selectedUser, setSelectedUser] = useState('');
  const [selectedRole, setSelectedRole] = useState('MEMBER');
  const [search, setSearch] = useState('');

  const memberUserUuids = new Set(
    (members ?? []).map((m) => m.user?.uuid).filter((uuid): uuid is string => !!uuid),
  );
  const availableUsers = users.filter((u) => !memberUserUuids.has(u.uuid));
  const filteredMembers = search
    ? (members ?? []).filter((m) => {
        const name = `${m.user.firstName} ${m.user.lastName} ${m.user.email}`.toLowerCase();
        return name.includes(search.toLowerCase());
      })
    : (members ?? []);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedUser || !workspace) return;
    addMember.mutate(
      { workspaceUuid: workspace.uuid, userUuid: selectedUser, role: selectedRole },
      { onSuccess: () => { setSelectedUser(''); setShowAdd(false); } },
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: `Workspace Members (${(members ?? []).length})` }]}
        primaryAction={
          <Button
            size="sm"
            onClick={() => setShowAdd(true)}
            disabled={!canInvite}
            title={!canInvite ? "You don't have permission to do this." : undefined}
          >
            <Plus size={14} /> Add member
          </Button>
        }
      />

      {(members ?? []).length > 5 && (
        <Input
          placeholder="Search members..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
      )}

      {showAdd && (
        <Card className="p-4">
          <form onSubmit={handleAdd} className="flex items-end gap-3">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">User</label>
              {/* Single-user selection — AssigneePicker is multi-select, so we keep Select + render an Avatar for ClickUp-style visual parity. */}
              <div className="flex items-center gap-2">
                {(() => {
                  const selected = users.find((u) => u.uuid === selectedUser);
                  return selected ? (
                    <Avatar
                      name={`${selected.firstName} ${selected.lastName}`}
                      src={selected.avatarUrl}
                      size="sm"
                    />
                  ) : null;
                })()}
                <Select value={selectedUser} onChange={(e) => setSelectedUser(e.target.value)} className="min-w-0 flex-1">
                  <option value="">Select user...</option>
                  {availableUsers.map((u) => (
                    <option key={u.uuid} value={u.uuid}>{u.firstName} {u.lastName} ({u.email})</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium uppercase text-slate-500 dark:text-slate-400">Role</label>
              <Select value={selectedRole} onChange={(e) => setSelectedRole(e.target.value)} className="w-32">
                <option value="ADMIN">Admin</option>
                <option value="MEMBER">Member</option>
              </Select>
            </div>
            <Button size="sm" type="submit" disabled={addMember.isPending || !selectedUser}>Add</Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setShowAdd(false)}>Cancel</Button>
          </form>
        </Card>
      )}

      {isLoading && (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-16 rounded-lg" />)}
        </div>
      )}

      {!isLoading && (members ?? []).length === 0 && (
        <EmptyState
          icon={Users}
          title="No members yet"
          description="Invite teammates to collaborate on this workspace."
          action={
            <Button onClick={() => setShowAdd(true)}>
              <Plus size={14} /> Add first member
            </Button>
          }
        />
      )}

      <div className="space-y-2">
        {filteredMembers.map((member: WorkspaceMember) => (
          <Card key={member.uuid} className="flex items-center gap-3 p-3">
            <Avatar
              name={`${member.user.firstName} ${member.user.lastName}`}
              src={member.user.avatarUrl}
              size="md"
            />
            <div className="flex-1">
              <div className="text-sm font-medium text-slate-900 dark:text-white">
                {member.user.firstName} {member.user.lastName}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">{member.user.email}</div>
            </div>
            {member.role === 'OWNER' ? (
              <Badge tone={ROLE_COLORS.OWNER}>
                <Shield size={12} /> {humanizeStatus(member.role)}
              </Badge>
            ) : (
              <Select
                value={member.role}
                onChange={(e) => {
                  if (workspace) {
                    updateRole.mutate({
                      workspaceUuid: workspace.uuid,
                      userUuid: member.user.uuid,
                      role: e.target.value,
                    });
                  }
                }}
                className="h-7 w-full sm:w-28 text-xs"
              >
                <option value="ADMIN">Admin</option>
                <option value="MEMBER">Member</option>
              </Select>
            )}
            {member.role !== 'OWNER' && (
              <button
                onClick={() => {
                  if (workspace) {
                    removeMember.mutate({ workspaceUuid: workspace.uuid, userUuid: member.user.uuid });
                  }
                }}
                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                aria-label="Remove member"
              >
                <Trash2 size={14} />
              </button>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
