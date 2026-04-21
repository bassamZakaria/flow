import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { attachmentsApi } from '@/core/api/endpoints/attachments.api';
import { useToast } from '@/ui/components/shared/toast';

export function useAttachments(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['attachments', taskUuid],
    queryFn: () => attachmentsApi.list(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useUploadAttachment() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, file, uploaderUuid }: { taskUuid: string; file: File; uploaderUuid?: string }) =>
      attachmentsApi.upload(taskUuid, file, uploaderUuid),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['attachments', vars.taskUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      success(`Uploaded ${vars.file.name}`);
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useDeleteAttachment() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuid }: { uuid: string; taskUuid: string }) => attachmentsApi.remove(uuid),
    onSuccess: (_, vars) => {
      void qc.invalidateQueries({ queryKey: ['attachments', vars.taskUuid], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['task'], refetchType: 'all' });
      void qc.invalidateQueries({ queryKey: ['tasks'], refetchType: 'all' });
      success('Attachment deleted');
    },
    onError: (err) => error((err as Error).message),
  });
}
