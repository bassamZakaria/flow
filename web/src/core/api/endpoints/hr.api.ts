import { apiClient } from '@/core/api/client';
import { GoogleCalendarStatus, VacationRequest, VacationStatus, VacationType } from '@/core/types/domain';

export interface CreateVacationRequestInput {
  requesterUuid: string;
  type: VacationType;
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface UpdateVacationRequestInput {
  type?: VacationType;
  startDate?: string;
  endDate?: string;
  reason?: string;
}

export interface ListVacationRequestsParams {
  requesterUuid?: string;
  status?: VacationStatus;
  type?: VacationType;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

export interface CalendarRangeParams {
  from: string;
  to: string;
  type?: VacationType;
}

export const hrApi = {
  create: (body: CreateVacationRequestInput) =>
    apiClient.post<VacationRequest>('/hr/vacation-requests', {
      ...body,
      startDate: new Date(body.startDate).toISOString(),
      endDate: new Date(body.endDate).toISOString(),
    }),

  update: (uuid: string, body: UpdateVacationRequestInput) =>
    apiClient.patch<VacationRequest>(`/hr/vacation-requests/${uuid}`, {
      ...body,
      startDate: body.startDate ? new Date(body.startDate).toISOString() : undefined,
      endDate: body.endDate ? new Date(body.endDate).toISOString() : undefined,
    }),

  cancel: (uuid: string) => apiClient.delete<VacationRequest>(`/hr/vacation-requests/${uuid}`),

  approve: (uuid: string, deciderUuid: string, note?: string) =>
    apiClient.post<VacationRequest>(`/hr/vacation-requests/${uuid}/approve`, { deciderUuid, note }),

  reject: (uuid: string, deciderUuid: string, note?: string) =>
    apiClient.post<VacationRequest>(`/hr/vacation-requests/${uuid}/reject`, { deciderUuid, note }),

  list: (params: ListVacationRequestsParams = {}) =>
    apiClient.get<{ items: VacationRequest[]; meta: { page: number; pageSize: number; total: number } }>(
      '/hr/vacation-requests',
      params as Record<string, unknown>,
    ),

  detail: (uuid: string) => apiClient.get<VacationRequest>(`/hr/vacation-requests/${uuid}`),

  calendar: (params: CalendarRangeParams) =>
    apiClient.get<VacationRequest[]>('/hr/vacation-requests/calendar', {
      from: new Date(params.from).toISOString(),
      to: new Date(params.to).toISOString(),
      type: params.type,
    }),

  outToday: () => apiClient.get<VacationRequest[]>('/hr/vacation-requests/out-today'),

  upcomingForUser: (requesterUuid: string) =>
    apiClient.get<VacationRequest[]>('/hr/vacation-requests/upcoming', { requesterUuid }),
};

export const googleCalendarApi = {
  status: (userUuid: string) =>
    apiClient.get<GoogleCalendarStatus>('/integrations/google-calendar/status', { userUuid }),
  initConnect: (userUuid: string) =>
    apiClient.post<{ authUrl: string }>('/integrations/google-calendar/connect/init', { userUuid }),
  disconnect: (userUuid: string) =>
    apiClient.delete<void>(`/integrations/google-calendar?userUuid=${userUuid}`),
};
