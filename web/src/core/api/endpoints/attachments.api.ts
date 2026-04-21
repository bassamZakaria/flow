import { apiClient } from '@/core/api/client';
import { TaskAttachment } from '@/core/types/domain';

export const attachmentsApi = {
  list: (taskUuid: string) =>
    apiClient.get<TaskAttachment[]>(`/tasks/${taskUuid}/attachments`),
  upload: (taskUuid: string, file: File, uploaderUuid?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (uploaderUuid) form.append('uploaderUuid', uploaderUuid);
    return apiClient.postForm<TaskAttachment>(`/tasks/${taskUuid}/attachments`, form);
  },
  remove: (uuid: string) =>
    apiClient.delete<void>(`/attachments/${uuid}`),
};
