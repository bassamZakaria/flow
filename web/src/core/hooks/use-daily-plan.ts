import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dailyPlanApi } from '@/core/api/endpoints/daily-plan.api';
import type { DailyPlanItemStatus, DailyPlanPrLinks, DailyPlanToday } from '@/core/types/daily-plan';
import { useToast } from '@/core/toast/toast-context';

const PLAN_KEY = ['daily-plan'] as const;

export function useDailyPlanToday(workspaceUuid: string | undefined) {
  return useQuery<DailyPlanToday>({
    queryKey: [...PLAN_KEY, 'today', workspaceUuid],
    queryFn: () => dailyPlanApi.today(workspaceUuid!),
    enabled: !!workspaceUuid,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useDailyPlanPrLinks(workspaceUuid: string | undefined) {
  return useQuery<DailyPlanPrLinks>({
    queryKey: [...PLAN_KEY, 'today', 'pr-links', workspaceUuid],
    queryFn: () => dailyPlanApi.todayPrLinks(workspaceUuid!),
    enabled: !!workspaceUuid,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

function invalidatePlan(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: PLAN_KEY, refetchType: 'all' });
  // Mutations on the planner can change running/total times — keep timer surfaces fresh.
  void qc.invalidateQueries({ queryKey: ['running-timer'], refetchType: 'all' });
}

export function useAddPlanItem(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (body: { taskUuid: string; plannedMinutes?: number; isPrivate?: boolean }) =>
      dailyPlanApi.addItem(workspaceUuid!, body),
    onSuccess: () => invalidatePlan(qc),
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdatePlanItem(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (vars: {
      itemUuid: string;
      plannedMinutes?: number | null;
      isPrivate?: boolean;
      status?: DailyPlanItemStatus;
    }) => {
      const { itemUuid, ...body } = vars;
      return dailyPlanApi.updateItem(workspaceUuid!, itemUuid, body);
    },
    onSuccess: () => invalidatePlan(qc),
    onError: (err) => error((err as Error).message),
  });
}

export function useRemovePlanItem(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (itemUuid: string) => dailyPlanApi.removeItem(workspaceUuid!, itemUuid),
    onSuccess: () => invalidatePlan(qc),
    onError: (err) => error((err as Error).message),
  });
}

export function useReorderPlan(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  const { error } = useToast();
  return useMutation({
    mutationFn: (itemUuids: string[]) => dailyPlanApi.reorder(workspaceUuid!, itemUuids),
    onSuccess: () => invalidatePlan(qc),
    onError: (err) => error((err as Error).message),
  });
}

export function useCommitPlan(workspaceUuid: string | undefined) {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: () => dailyPlanApi.commit(workspaceUuid!),
    onSuccess: () => {
      invalidatePlan(qc);
      success('Day started');
    },
    onError: (err) => error((err as Error).message),
  });
}
