import { apiClient } from '@/core/api/client';
import { TaskPhase, PhaseStep } from '@/core/types/domain';

export const phasesApi = {
  listForTask: (taskUuid: string) =>
    apiClient.get<TaskPhase[]>(`/tasks/${taskUuid}/phases`),
  transition: (phaseUuid: string, body: { toStatus: string; comment?: string; reviewerUuid?: string }) =>
    apiClient.post<TaskPhase>(`/phases/${phaseUuid}/transition`, body),
  updateStep: (stepUuid: string, body: { assigneeUuid?: string | null; estimatedMinutes?: number }) =>
    apiClient.patch<PhaseStep>(`/steps/${stepUuid}`, body),
};
