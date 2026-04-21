import { useQuery } from '@tanstack/react-query';
import { reviewRoundsApi } from '@/core/api/endpoints/review-rounds.api';

export function useReviewRounds(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['review-rounds', taskUuid],
    queryFn: () => reviewRoundsApi.list(taskUuid!),
    enabled: !!taskUuid,
  });
}
