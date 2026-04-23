import { apiClient } from '../client';
import { GroupedLifecycle, TaskLifecycleStep, TaskStatusLog } from '@/core/types/domain';

export const lifecycleApi = {
  /** Returns the lifecycle grouped into 3 phases (Design, Development, Demo). */
  getSteps: (taskUuid: string) =>
    apiClient.get<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle`),

  transition: (taskUuid: string, toStep: string) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/transition`, { toStep }),

  bounceFromDemo: (taskUuid: string, feedback: string | null) =>
    apiClient.post<GroupedLifecycle>(
      `/tasks/${taskUuid}/lifecycle/bounce-from-demo`,
      feedback ? { feedback } : {},
    ),

  getLog: (taskUuid: string) =>
    apiClient.get<TaskStatusLog[]>(`/tasks/${taskUuid}/lifecycle/log`),

  updateStep: (stepUuid: string, body: { assigneeUuid?: string; estimatedMinutes?: number }) =>
    apiClient.patch<TaskLifecycleStep>(`/lifecycle-steps/${stepUuid}`, body),

  markDeployed: (taskUuid: string, body: { version: string; deployedAt: string }) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/deploy`, body),

  setReviewRoundCount: (taskUuid: string, count: number) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/review-round-count`, { count }),

  setCurrentDevAttempt: (taskUuid: string, attempt: number) =>
    apiClient.post<GroupedLifecycle>(`/tasks/${taskUuid}/lifecycle/dev-attempt`, { attempt }),
};
