import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { invitationsApi } from '@/core/api/endpoints/invitations.api';
import type { InvitationMode } from '@/core/types/invitation';
import type { WorkspaceRole } from '@/core/types/domain';

export function usePendingInvitations(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['invitations', workspaceUuid],
    queryFn: () => invitationsApi.list(workspaceUuid!, 'PENDING'),
    enabled: !!workspaceUuid,
  });
}

export function useCreateInvitations(workspaceUuid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { emails: string[]; role?: WorkspaceRole; mode?: InvitationMode }) =>
      invitationsApi.create(workspaceUuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['invitations', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useRevokeInvitation(workspaceUuid: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (invitationUuid: string) => invitationsApi.revoke(workspaceUuid, invitationUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['invitations', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useResendInvitation(workspaceUuid: string) {
  return useMutation({
    mutationFn: (invitationUuid: string) => invitationsApi.resend(workspaceUuid, invitationUuid),
  });
}

export function useAcceptInvitation() {
  return useMutation({
    mutationFn: (token: string) => invitationsApi.accept(token),
  });
}
