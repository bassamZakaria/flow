import { apiClient } from '../client';
import { GroupedLifecycle, TaskLifecycleStep, TaskStatusLog } from '@/core/types/domain';

export const lifecycleApi = {
  /** Returns the lifecycle grouped into 3 phases (Design, Development, Demo). */
  getSteps: (taskUuid: string) =>
    apiClient.get<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle`),

  transition: (taskUuid: string, toStep: string, opts: { override?: boolean } = {}) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/transition`, {
      toStep,
      override: opts.override === true,
    }),

  getLog: (taskUuid: string) =>
    apiClient.get<TaskStatusLog[]>(`/tasks/${taskUuid}/lifecycle/log`),

  updateStep: (stepUuid: string, body: { assigneeUuids?: string[]; estimatedMinutes?: number }) =>
    apiClient.patch<TaskLifecycleStep>(`/lifecycle-steps/${stepUuid}`, body),

  startStep: (stepUuid: string) =>
    apiClient.post<GroupedLifecycle>(`/lifecycle-steps/${stepUuid}/start`, {}),

  markDeployed: (taskUuid: string, body: { version: string; deployedAt: string }) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/deploy`, body),

  setCurrentDevAttempt: (taskUuid: string, attempt: number) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/dev-attempt`, { attempt }),
};
