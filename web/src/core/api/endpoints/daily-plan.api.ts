import { apiClient } from '@/core/api/client';
import type { DailyPlanItemStatus, DailyPlanPrLinks, DailyPlanToday } from '@/core/types/daily-plan';

export const dailyPlanApi = {
  today: (workspaceUuid: string, date?: string) =>
    apiClient.get<DailyPlanToday>('/daily-plans/today', { workspaceUuid, ...(date ? { date } : {}) }),

  todayPrLinks: (workspaceUuid: string) =>
    apiClient.get<DailyPlanPrLinks>('/daily-plans/today/pr-links', { workspaceUuid }),

  addItem: (
    workspaceUuid: string,
    body: { taskUuid: string; plannedMinutes?: number; isPrivate?: boolean },
  ) => apiClient.post<DailyPlanToday>(`/daily-plans/items?workspaceUuid=${workspaceUuid}`, body),

  updateItem: (
    workspaceUuid: string,
    itemUuid: string,
    body: { plannedMinutes?: number | null; isPrivate?: boolean; status?: DailyPlanItemStatus },
  ) => apiClient.patch<DailyPlanToday>(`/daily-plans/items/${itemUuid}?workspaceUuid=${workspaceUuid}`, body),

  removeItem: (workspaceUuid: string, itemUuid: string) =>
    apiClient.delete<DailyPlanToday>(`/daily-plans/items/${itemUuid}?workspaceUuid=${workspaceUuid}`),

  reorder: (workspaceUuid: string, itemUuids: string[]) =>
    apiClient.post<DailyPlanToday>(`/daily-plans/reorder?workspaceUuid=${workspaceUuid}`, { itemUuids }),

  commit: (workspaceUuid: string) =>
    apiClient.post<DailyPlanToday>(`/daily-plans/commit?workspaceUuid=${workspaceUuid}`, {}),
};
