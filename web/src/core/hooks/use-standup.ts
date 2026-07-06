import { useQuery } from '@tanstack/react-query';
import { standupApi } from '@/core/api/endpoints/standup.api';
import { StandupData } from '@/core/types/standup';

export function useStandupGenerate(
  workspaceUuid: string | undefined,
  date: string,
  enabled = true,
) {
  return useQuery({
    queryKey: ['standup-generate', workspaceUuid, date],
    queryFn: () => standupApi.generate(workspaceUuid!, date),
    enabled: !!workspaceUuid && enabled,
    staleTime: 0,
  });
}

export function useStandupHistory(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['standup-history', workspaceUuid],
    queryFn: () => standupApi.history(workspaceUuid!),
    enabled: !!workspaceUuid,
  });
}

export function useStandupHistoryBatch(
  workspaceUuid: string | undefined,
  days = 14,
) {
  return useQuery({
    queryKey: ['standup-history-batch', workspaceUuid, days],
    queryFn: () => standupApi.historyBatch(workspaceUuid!, days),
    enabled: !!workspaceUuid,
    staleTime: 60_000,
  });
}

export function useStandupReport(workspaceUuid: string | undefined, reportUuid: string | null) {
  return useQuery({
    queryKey: ['standup-report', workspaceUuid, reportUuid],
    queryFn: () => standupApi.report(workspaceUuid!, reportUuid!),
    enabled: !!workspaceUuid && !!reportUuid,
  });
}

/**
 * Historical saved reports generated before the `suggestions` field landed may
 * omit it. Normalise so downstream components always have safe defaults.
 */
export function normaliseStandup(raw: StandupData | undefined): StandupData | undefined {
  if (!raw) return undefined;
  return {
    ...raw,
    members: (raw.members ?? []).map((m) => ({
      ...m,
      suggestions: m.suggestions ?? { yesterday: '', today: '', blockers: '' },
    })),
    squads: raw.squads ?? [],
    thresholdBuckets: raw.thresholdBuckets ?? {
      thresholdMinutes: 420,
      underThreshold: [],
      zeroLogs: [],
      met: [],
    },
    topHours: raw.topHours ?? [],
    consolidatedAsks: raw.consolidatedAsks ?? [],
  };
}
