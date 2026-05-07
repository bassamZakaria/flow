import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { workspacesApi } from '@/core/api/endpoints/workspaces.api';
import { useToast } from '@/core/toast/toast-context';

export function useWorkspaces() {
  return useQuery({
    queryKey: ['workspaces'],
    queryFn: () => workspacesApi.list(),
  });
}

export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: workspacesApi.create,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspaces'], refetchType: 'all' });
    },
  });
}

export function useWorkspaceMembers(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['workspace-members', workspaceUuid],
    queryFn: () => workspacesApi.listMembers(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useAddWorkspaceMember() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ workspaceUuid, userUuid, role }: { workspaceUuid: string; userUuid: string; role?: string }) =>
      workspacesApi.addMember(workspaceUuid, { userUuid, role }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace-members'], refetchType: 'all' });
      success('Member added');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateWorkspaceMemberRole() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ workspaceUuid, userUuid, role }: { workspaceUuid: string; userUuid: string; role: string }) =>
      workspacesApi.updateMemberRole(workspaceUuid, userUuid, { role }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace-members'], refetchType: 'all' });
      success('Role updated');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRemoveWorkspaceMember() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ workspaceUuid, userUuid }: { workspaceUuid: string; userUuid: string }) =>
      workspacesApi.removeMember(workspaceUuid, userUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace-members'], refetchType: 'all' });
      success('Member removed');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useSetMemberGithubLogin() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({
      workspaceUuid,
      userUuid,
      githubLogin,
    }: {
      workspaceUuid: string;
      userUuid: string;
      githubLogin: string | null;
    }) =>
      workspacesApi.setMemberGithubLogin(workspaceUuid, userUuid, { githubLogin }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workspace-members'], refetchType: 'all' });
      success('GitHub link updated');
    },
    onError: (err) => error((err as Error).message),
  });
}
