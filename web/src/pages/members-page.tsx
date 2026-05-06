import { useState } from 'react';
import { Icon } from '@/ui/atoms';
import { PageHeader } from '@/ui/layouts/page-header';
import { EmptyState, Card, Button, Input, Select, Avatar, Badge, Skeleton } from '@/ui/primitives';
import {
  useWorkspaceMembers,
  useUpdateWorkspaceMemberRole,
  useRemoveWorkspaceMember,
} from '@/core/hooks/use-workspaces';
import { useCurrentWorkspace } from '@/core/hooks/use-current-workspace';
import { useAuth } from '@/core/hooks/use-auth';
import { useWorkspacePermissions } from '@/core/hooks/use-permissions';
import {
  usePendingInvitations,
  useRevokeInvitation,
  useResendInvitation,
} from '@/core/hooks/use-invitations';
import { PermissionKey } from '@/core/types/permission';
import { WorkspaceMember } from '@/core/types/domain';
import { humanizeStatus } from '@/core/utils/formatters';
import { displayUserName, displayUserInitials } from '@/core/utils/display';
import { InviteMembersDialog } from '@/ui/members/invite-members-dialog';

const ROLE_COLORS: Record<string, string> = {
  OWNER: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  ADMIN: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  MEMBER: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
};

type Tab = 'active' | 'pending';

export function MembersPage() {
  const { workspace } = useCurrentWorkspace();
  const { user } = useAuth();

  const { data: members, isLoading } = useWorkspaceMembers(workspace?.uuid);
  const currentMember = members?.find((m) => m.user?.uuid === user?.uuid);
  const { can } = useWorkspacePermissions(workspace?.uuid, currentMember?.role);
  const canInvite = can(PermissionKey.MembersInvite);
  const canChangeRole = can(PermissionKey.MembersChangeRole);
  const canRemove = can(PermissionKey.MembersRemove);

  const updateRole = useUpdateWorkspaceMemberRole();
  const removeMember = useRemoveWorkspaceMember();

  const { data: pending, isLoading: pendingLoading } = usePendingInvitations(workspace?.uuid);
  const revokeInvitation = useRevokeInvitation(workspace?.uuid ?? '');
  const resendInvitation = useResendInvitation(workspace?.uuid ?? '');

  const [inviteOpen, setInviteOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('active');
  const [search, setSearch] = useState('');

  const filteredMembers = search
    ? (members ?? []).filter((m) => {
        const name = `${m.user.firstName} ${m.user.lastName} ${m.user.email}`.toLowerCase();
        return name.includes(search.toLowerCase());
      })
    : (members ?? []);

  const pendingList = pending?.invitations ?? [];

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        breadcrumbs={[{ label: `Members (${(members ?? []).length})` }]}
        primaryAction={
          <Button
            size="sm"
            onClick={() => setInviteOpen(true)}
            disabled={!canInvite}
            title={!canInvite ? "You don't have permission to do this." : undefined}
            aria-label="Invite members"
            className="whitespace-nowrap shrink-0"
          >
            <Icon name="Mail" size={14} /> Invite members
          </Button>
        }
      />

      <div
        role="tablist"
        aria-label="Members view"
        className="flex gap-1 border-b border-slate-200 dark:border-slate-700"
      >
        <button
          role="tab"
          aria-selected={tab === 'active'}
          onClick={() => setTab('active')}
          className={`px-3 py-2 text-sm whitespace-nowrap shrink-0 ${
            tab === 'active'
              ? 'border-b-2 border-brand-500 font-medium text-slate-900 dark:text-white'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Members
        </button>
        <button
          role="tab"
          aria-selected={tab === 'pending'}
          onClick={() => setTab('pending')}
          className={`px-3 py-2 text-sm whitespace-nowrap shrink-0 ${
            tab === 'pending'
              ? 'border-b-2 border-brand-500 font-medium text-slate-900 dark:text-white'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          Pending invitations
          {pendingList.length > 0 && (
            <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600 dark:bg-slate-700 dark:text-slate-300">
              {pendingList.length}
            </span>
          )}
        </button>
      </div>

      {tab === 'active' && (
        <>
          {(members ?? []).length > 5 && (
            <Input
              placeholder="Search members..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
              aria-label="Search members"
            />
          )}

          {isLoading && (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 rounded-lg" />
              ))}
            </div>
          )}

          {!isLoading && (members ?? []).length === 0 && (
            <EmptyState
              icon="Users"
              title="No members yet"
              description="Invite teammates to collaborate on this workspace."
              action={
                <Button onClick={() => setInviteOpen(true)} disabled={!canInvite}>
                  <Icon name="Mail" size={14} /> Invite members
                </Button>
              }
            />
          )}

          <div className="space-y-2">
            {filteredMembers.map((member: WorkspaceMember) => (
              <Card key={member.uuid} className="flex flex-wrap items-center gap-3 p-3">
                <Avatar
                  name={`${member.user.firstName} ${member.user.lastName}`}
                  src={member.user.avatarUrl}
                  size="md"
                  invited={!!member.user.invitedAt}
                  initials={displayUserInitials(member.user)}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {displayUserName(member.user)}
                    </span>
                    {member.user.invitedAt && (
                      <Badge tone="bg-slate-100 text-slate-500 dark:bg-slate-700/60 dark:text-slate-400" className="shrink-0">
                        Invited
                      </Badge>
                    )}
                  </div>
                  <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                    {member.user.email}
                  </div>
                </div>
                {member.role === 'OWNER' ? (
                  <Badge tone={ROLE_COLORS.OWNER}>
                    <Icon name="Shield" size={12} /> {humanizeStatus(member.role)}
                  </Badge>
                ) : canChangeRole ? (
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
                    className="h-7 w-full sm:w-28 text-xs shrink-0"
                    aria-label={`Role for ${member.user.firstName} ${member.user.lastName}`}
                  >
                    <option value="ADMIN">Admin</option>
                    <option value="MEMBER">Member</option>
                    <option value="VIEWER">Viewer</option>
                  </Select>
                ) : (
                  <Badge tone={ROLE_COLORS[member.role as keyof typeof ROLE_COLORS] ?? 'neutral'}>
                    {humanizeStatus(member.role)}
                  </Badge>
                )}
                {member.role !== 'OWNER' && canRemove && (
                  <button
                    onClick={() => {
                      if (workspace) {
                        removeMember.mutate({
                          workspaceUuid: workspace.uuid,
                          userUuid: member.user.uuid,
                        });
                      }
                    }}
                    className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                    aria-label="Remove member"
                  >
                    <Icon name="Trash2" size={14} />
                  </button>
                )}
              </Card>
            ))}
          </div>
        </>
      )}

      {tab === 'pending' && (
        <div>
          {pendingLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 rounded-lg" />
              ))}
            </div>
          ) : pendingList.length === 0 ? (
            <EmptyState
              icon="Mail"
              title="No pending invitations"
              description="Invitations you send appear here until accepted."
              action={
                <Button onClick={() => setInviteOpen(true)} disabled={!canInvite}>
                  <Icon name="Mail" size={14} /> Invite members
                </Button>
              }
            />
          ) : (
            <div className="space-y-2">
              {pendingList.map((inv) => (
                <Card
                  key={inv.uuid}
                  className="flex flex-wrap items-center gap-3 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-slate-900 dark:text-white">
                      {inv.email}
                    </div>
                    <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                      Invited by{' '}
                      {inv.invitedBy
                        ? `${inv.invitedBy.firstName} ${inv.invitedBy.lastName}`
                        : '—'}{' '}
                      · {new Date(inv.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                  <Badge tone={ROLE_COLORS[inv.role] ?? ROLE_COLORS.MEMBER}>
                    {humanizeStatus(inv.role)}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => resendInvitation.mutate(inv.uuid)}
                    disabled={resendInvitation.isPending}
                    className="whitespace-nowrap shrink-0"
                    aria-label={`Resend invitation to ${inv.email}`}
                  >
                    Resend
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => revokeInvitation.mutate(inv.uuid)}
                    disabled={revokeInvitation.isPending}
                    className="whitespace-nowrap shrink-0 text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                    aria-label={`Revoke invitation to ${inv.email}`}
                  >
                    Revoke
                  </Button>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {workspace && (
        <InviteMembersDialog
          workspaceUuid={workspace.uuid}
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
        />
      )}
    </div>
  );
}
