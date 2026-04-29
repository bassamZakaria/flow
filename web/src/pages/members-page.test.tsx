import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MembersPage } from './members-page';
import { WorkspaceRole } from '@/core/types/domain';
import { PermissionKey } from '@/core/types/permission';

// Hoisted mock factories
const useWorkspaceMembersMock = vi.fn();
const useWorkspacePermissionsMock = vi.fn();
const usePendingInvitationsMock = vi.fn();
const useCurrentWorkspaceMock = vi.fn();
const useAuthMock = vi.fn();

vi.mock('@/core/hooks/use-workspaces', () => ({
  useWorkspaceMembers: (...args: unknown[]) => useWorkspaceMembersMock(...args),
  useUpdateWorkspaceMemberRole: () => ({ mutate: vi.fn() }),
  useRemoveWorkspaceMember: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/core/hooks/use-permissions', () => ({
  useWorkspacePermissions: (...args: unknown[]) => useWorkspacePermissionsMock(...args),
}));
vi.mock('@/core/hooks/use-invitations', () => ({
  usePendingInvitations: (...args: unknown[]) => usePendingInvitationsMock(...args),
  useRevokeInvitation: () => ({ mutate: vi.fn() }),
  useResendInvitation: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/core/hooks/use-current-workspace', () => ({
  useCurrentWorkspace: () => useCurrentWorkspaceMock(),
}));
vi.mock('@/core/hooks/use-auth', () => ({
  useAuth: () => useAuthMock(),
}));
vi.mock('@/ui/members/invite-members-dialog', () => ({
  InviteMembersDialog: () => null,
}));

const owner = {
  uuid: 'm-owner',
  role: WorkspaceRole.Owner,
  user: { uuid: 'u-owner', firstName: 'Owen', lastName: 'Owner', email: 'o@t', avatarUrl: null },
};
const admin = {
  uuid: 'm-admin',
  role: WorkspaceRole.Admin,
  user: { uuid: 'u-admin', firstName: 'Ada', lastName: 'Admin', email: 'a@t', avatarUrl: null },
};
const memberRow = {
  uuid: 'm-member',
  role: WorkspaceRole.Member,
  user: { uuid: 'u-member', firstName: 'Mae', lastName: 'Member', email: 'me@t', avatarUrl: null },
};

function setup({ canChangeRole, canRemove }: { canChangeRole: boolean; canRemove: boolean }) {
  useWorkspaceMembersMock.mockReturnValue({ data: [owner, admin, memberRow], isLoading: false });
  usePendingInvitationsMock.mockReturnValue({ data: { invitations: [] }, isLoading: false });
  useCurrentWorkspaceMock.mockReturnValue({ workspace: { uuid: 'ws-1', name: 'WS' } });
  useAuthMock.mockReturnValue({ user: { uuid: 'u-member' } });
  useWorkspacePermissionsMock.mockImplementation(() => ({
    can: (key: PermissionKey) => {
      if (key === PermissionKey.MembersChangeRole) return canChangeRole;
      if (key === PermissionKey.MembersRemove) return canRemove;
      if (key === PermissionKey.MembersInvite) return false;
      return false;
    },
    matrix: [],
    isLoading: false,
    role: WorkspaceRole.Member,
  }));
}

describe('MembersPage — row controls gated on permission (D-008)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the role <select> for non-owners when can(MembersChangeRole) is true', () => {
    setup({ canChangeRole: true, canRemove: false });
    render(<MembersPage />);
    // Role select is present for Admin + Member rows (Owner is rendered as a Badge)
    expect(screen.getByRole('combobox', { name: /Role for Ada Admin/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Role for Mae Member/i })).toBeInTheDocument();
  });

  it('hides the role <select> when can(MembersChangeRole) is false (Member without permission)', () => {
    setup({ canChangeRole: false, canRemove: false });
    render(<MembersPage />);
    expect(screen.queryByRole('combobox', { name: /Role for Ada Admin/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Role for Mae Member/i })).not.toBeInTheDocument();
  });

  it('still renders an Owner badge regardless of permission', () => {
    setup({ canChangeRole: false, canRemove: false });
    render(<MembersPage />);
    expect(screen.getByText('Owner')).toBeInTheDocument();
  });

  it('shows Remove buttons only when can(MembersRemove) is true', () => {
    setup({ canChangeRole: true, canRemove: true });
    render(<MembersPage />);
    expect(screen.getAllByRole('button', { name: /Remove member/i })).toHaveLength(2);
  });

  it('hides Remove buttons when can(MembersRemove) is false', () => {
    setup({ canChangeRole: true, canRemove: false });
    render(<MembersPage />);
    expect(screen.queryAllByRole('button', { name: /Remove member/i })).toHaveLength(0);
  });

  it('the Owner row never has a Remove button even when can(MembersRemove) is true', () => {
    setup({ canChangeRole: true, canRemove: true });
    render(<MembersPage />);
    // 2 non-owner rows -> 2 remove buttons.
    expect(screen.getAllByRole('button', { name: /Remove member/i })).toHaveLength(2);
  });

  it('Invite button is disabled with explanatory tooltip when MembersInvite is false', () => {
    setup({ canChangeRole: false, canRemove: false });
    render(<MembersPage />);
    const btn = screen.getByRole('button', { name: /Invite members/i });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('title', "You don't have permission to do this.");
  });
});
