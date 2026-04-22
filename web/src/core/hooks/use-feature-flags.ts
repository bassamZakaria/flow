import { useQuery } from '@tanstack/react-query';
import { featureFlagsApi, FeatureFlags } from '@/core/api/endpoints/feature-flags.api';

const DEFAULTS: FeatureFlags = {
  // authEnabled defaults to false so the dev app is usable even when the API
  // is offline or the flags endpoint fails. Production re-enables it via the
  // live FEATURE_AUTH_ENABLED env var returned by /api/v1/feature-flags.
  authEnabled: false,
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
