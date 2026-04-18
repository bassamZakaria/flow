import { apiClient } from '../client';
import { Task, TaskLifecycleStep, TaskStatusLog } from '@/core/types/domain';

export const lifecycleApi = {
  getSteps: (taskUuid: string) =>
    apiClient.get<TaskLifecycleStep[]>(`/tasks/${taskUuid}/lifecycle`),

  transition: (taskUuid: string, toStep: string) =>
    apiClient.post<Task>(`/tasks/${taskUuid}/lifecycle/transition`, { toStep }),

  getLog: (taskUuid: string) =>
    apiClient.get<TaskStatusLog[]>(`/tasks/${taskUuid}/lifecycle/log`),

  updateStep: (stepUuid: string, body: { assigneeUuid?: string; estimatedMinutes?: number }) =>
    apiClient.patch<TaskLifecycleStep>(`/lifecycle-steps/${stepUuid}`, body),
};
