import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { reportsApi, type CreateSavedReportBody, type RunReportBody, type UpdateSavedReportBody } from '@/core/api/endpoints/reports.api';

export function useReportDefinitions() {
  return useQuery({
    queryKey: ['report-definitions'],
    queryFn: () => reportsApi.listDefinitions(),
    staleTime: 5 * 60_000,
  });
}

export function useSavedReports(workspaceUuid: string | undefined) {
  return useQuery({
    queryKey: ['saved-reports', workspaceUuid],
    queryFn: () => reportsApi.listSaved(workspaceUuid!),
    enabled: Boolean(workspaceUuid),
  });
}

export function useRunReport(workspaceUuid: string | undefined) {
  return useMutation({
    mutationFn: (body: RunReportBody) => reportsApi.run(workspaceUuid!, body),
  });
}

export function useRunSavedReport() {
  return useMutation({
    mutationFn: (uuid: string) => reportsApi.runSaved(uuid),
  });
}

export function useCreateSavedReport(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSavedReportBody) => reportsApi.createSaved(workspaceUuid!, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saved-reports', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useUpdateSavedReport(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ uuid, body }: { uuid: string; body: UpdateSavedReportBody }) =>
      reportsApi.updateSaved(uuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saved-reports', workspaceUuid], refetchType: 'all' });
    },
  });
}

export function useDeleteSavedReport(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uuid: string) => reportsApi.deleteSaved(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['saved-reports', workspaceUuid], refetchType: 'all' });
    },
  });
}
