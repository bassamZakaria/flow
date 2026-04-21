import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarRangeParams,
  CreateVacationRequestInput,
  hrApi,
  ListVacationRequestsParams,
  UpdateVacationRequestInput,
  googleCalendarApi,
} from '@/core/api/endpoints/hr.api';
import { useToast } from '@/ui/components/shared/toast';

const ALL_KEYS = ['vacation-requests', 'vacation-calendar', 'vacation-out-today', 'vacation-upcoming'] as const;

function invalidateAll(qc: ReturnType<typeof useQueryClient>) {
  for (const key of ALL_KEYS) {
    void qc.invalidateQueries({ queryKey: [key], refetchType: 'all' });
  }
}

export function useVacationRequests(
  params: ListVacationRequestsParams = {},
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: ['vacation-requests', params],
    queryFn: () => hrApi.list(params),
    enabled: options.enabled ?? true,
  });
}

export function useVacationCalendar(params: CalendarRangeParams | null) {
  return useQuery({
    queryKey: ['vacation-calendar', params],
    queryFn: () => hrApi.calendar(params!),
    enabled: !!params,
  });
}

export function useOutToday() {
  return useQuery({
    queryKey: ['vacation-out-today'],
    queryFn: () => hrApi.outToday(),
  });
}

export function useMyUpcomingVacations(userUuid: string | undefined) {
  return useQuery({
    queryKey: ['vacation-upcoming', userUuid],
    queryFn: () => hrApi.upcomingForUser(userUuid!),
    enabled: !!userUuid,
  });
}

export function useCreateVacationRequest() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (input: CreateVacationRequestInput) => hrApi.create(input),
    onSuccess: () => {
      invalidateAll(qc);
      success('Vacation request submitted');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useUpdateVacationRequest() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, input }: { uuid: string; input: UpdateVacationRequestInput }) =>
      hrApi.update(uuid, input),
    onSuccess: () => {
      invalidateAll(qc);
      success('Request updated');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useCancelVacationRequest() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => hrApi.cancel(uuid),
    onSuccess: () => {
      invalidateAll(qc);
      success('Request cancelled');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useApproveVacation() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, deciderUuid, note }: { uuid: string; deciderUuid: string; note?: string }) =>
      hrApi.approve(uuid, deciderUuid, note),
    onSuccess: () => {
      invalidateAll(qc);
      success('Request approved');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useRejectVacation() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ uuid, deciderUuid, note }: { uuid: string; deciderUuid: string; note?: string }) =>
      hrApi.reject(uuid, deciderUuid, note),
    onSuccess: () => {
      invalidateAll(qc);
      success('Request rejected');
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useGoogleCalendarStatus(userUuid: string | undefined) {
  return useQuery({
    queryKey: ['google-calendar-status', userUuid],
    queryFn: () => googleCalendarApi.status(userUuid!),
    enabled: !!userUuid,
  });
}

export function useConnectGoogleCalendar() {
  const { error } = useToast();
  return useMutation({
    mutationFn: (userUuid: string) => googleCalendarApi.initConnect(userUuid),
    onSuccess: (res) => {
      window.location.href = res.authUrl;
    },
    onError: (err) => error((err as Error).message),
  });
}

export function useDisconnectGoogleCalendar() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (userUuid: string) => googleCalendarApi.disconnect(userUuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['google-calendar-status'], refetchType: 'all' });
      success('Google Calendar disconnected');
    },
    onError: (err) => error((err as Error).message),
  });
}
