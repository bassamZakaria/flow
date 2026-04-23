import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { remindersApi, type CreateReminderBody } from '@/core/api/endpoints/reminders.api';
import { useToast } from '@/core/toast/toast-context';

export function useRemindersForTask(taskUuid: string | undefined) {
  return useQuery({
    queryKey: ['reminders', 'task', taskUuid],
    queryFn: () => remindersApi.listForTask(taskUuid!),
    enabled: !!taskUuid,
  });
}

export function useMyUpcomingReminders() {
  return useQuery({
    queryKey: ['reminders', 'me', 'upcoming'],
    queryFn: () => remindersApi.listForUser(true),
  });
}

export function useCreateReminder() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: ({ taskUuid, ...body }: CreateReminderBody & { taskUuid: string }) =>
      remindersApi.create(taskUuid, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reminders'], refetchType: 'all' });
      success('Reminder set');
    },
    onError: (e: Error) => error(e.message),
  });
}

export function useDeleteReminder() {
  const qc = useQueryClient();
  const { success, error } = useToast();
  return useMutation({
    mutationFn: (uuid: string) => remindersApi.remove(uuid),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['reminders'], refetchType: 'all' });
      success('Reminder removed');
    },
    onError: (e: Error) => error(e.message),
  });
}
