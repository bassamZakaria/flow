import { apiClient } from '@/core/api/client';
import type { Invitation, InvitationResult, InvitationMode } from '@/core/types/invitation';
import type { WorkspaceRole } from '@/core/types/domain';

export const invitationsApi = {
  list: (workspaceUuid: string, status?: string) =>
    apiClient.get<{ invitations: Invitation[] }>(
      `/workspaces/${workspaceUuid}/invitations`,
      status ? { status } : undefined,
    ),
  create: (
    workspaceUuid: string,
    body: { emails: string[]; role?: WorkspaceRole; mode?: InvitationMode },
  ) =>
    apiClient.post<{ results: InvitationResult[] }>(
      `/workspaces/${workspaceUuid}/invitations`,
      body,
    ),
  revoke: (workspaceUuid: string, invitationUuid: string) =>
    apiClient.delete<{ ok: true }>(
      `/workspaces/${workspaceUuid}/invitations/${invitationUuid}`,
    ),
  resend: (workspaceUuid: string, invitationUuid: string) =>
    apiClient.post<{ ok: true }>(
      `/workspaces/${workspaceUuid}/invitations/${invitationUuid}/resend`,
      {},
    ),
  accept: (token: string) =>
    apiClient.post<{ workspaceUuid: string }>(`/invitations/accept`, { token }),
};
