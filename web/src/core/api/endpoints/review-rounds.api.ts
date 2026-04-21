import { apiClient } from '../client';
import { ReviewRound } from '@/core/types/domain';

export const reviewRoundsApi = {
  list: (taskUuid: string) =>
    apiClient.get<ReviewRound[]>(`/tasks/${taskUuid}/review-rounds`),
};
