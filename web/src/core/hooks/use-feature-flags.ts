import { useQuery } from '@tanstack/react-query';
import { featureFlagsApi, FeatureFlags } from '@/core/api/endpoints/feature-flags.api';

const DEFAULTS: FeatureFlags = {
  authEnabled: true,
  watchersEnabled: true,
  checklistsEnabled: true,
  attachmentsEnabled: true,
  reviewRoundsEnabled: true,
  ganttEnabled: true,
  schedulerEnabled: true,
  workloadEnabled: true,
  standupEnabled: true,
  timesheetsEnabled: true,
  squadsEnabled: true,
  hrEnabled: true,
  importEnabled: true,
};

export function useFeatureFlags() {
  const { data } = useQuery({
    queryKey: ['feature-flags'],
    queryFn: featureFlagsApi.get,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  return data ?? DEFAULTS;
}
