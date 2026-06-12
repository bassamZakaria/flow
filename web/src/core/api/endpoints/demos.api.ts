import { apiClient } from '@/core/api/client';
import type {
  ConcludeDemoInput,
  DemoSessionDetail,
  DemoSessionSummary,
} from '@/core/types/domain';

export interface ListDemosFilters {
  projectUuid?: string;
  concludedByUuid?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface PagedDemos {
  items: DemoSessionSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export const demosApi = {
  conclude(input: ConcludeDemoInput): Promise<DemoSessionDetail> {
    return apiClient.post<DemoSessionDetail>('/demo-sessions', input);
  },
  list(workspaceUuid: string, filters: ListDemosFilters = {}): Promise<PagedDemos> {
    return apiClient.get<PagedDemos>('/demo-sessions', {
      workspaceUuid,
      ...filters,
    } as Record<string, unknown>);
  },
  getOne(uuid: string): Promise<DemoSessionDetail> {
    return apiClient.get<DemoSessionDetail>(`/demo-sessions/${uuid}`);
  },
  remove(uuid: string): Promise<void> {
    return apiClient.delete<void>(`/demo-sessions/${uuid}`);
  },
};
