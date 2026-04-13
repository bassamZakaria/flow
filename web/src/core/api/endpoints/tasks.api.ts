import { apiClient } from '@/core/api/client';
import { Task } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export interface ListTasksParams {
  [key: string]: unknown;
  boardUuid?: string;
  columnUuid?: string;
  status?: string;
  type?: string;
  priority?: string;
  labelUuid?: string;
  assigneeUuid?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export const tasksApi = {
  listForProject: (projectUuid: string, params?: ListTasksParams) =>
    apiClient.get<Paginated<Task>>(
      `/projects/${projectUuid}/tasks`,
      params as Record<string, unknown> | undefined,
    ),
  get: (uuid: string) => apiClient.get<Task & Record<string, unknown>>(`/tasks/${uuid}`),
  create: (body: {
    projectUuid: string;
    title: string;
    description?: string;
    type?: string;
    priority?: string;
    boardColumnUuid?: string;
    assigneeUuid?: string;
    projectListUuid?: string;
    creatorUuid?: string;
    labelUuids?: string[];
  }) => apiClient.post<Task>('/tasks', body),
  update: (uuid: string, body: Partial<Task> & { labelUuids?: string[]; assigneeUuid?: string; projectListUuid?: string }) =>
    apiClient.patch<Task>(`/tasks/${uuid}`, body),
  remove: (uuid: string) => apiClient.delete<void>(`/tasks/${uuid}`),
  move: (uuid: string, body: { boardColumnUuid: string; beforeUuid?: string; afterUuid?: string }) =>
    apiClient.post<Task>(`/tasks/${uuid}/move`, body),
};
