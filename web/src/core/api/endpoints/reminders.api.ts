import { apiClient } from '@/core/api/client';

export interface Reminder {
  id: number;
  uuid: string;
  taskId: number;
  taskUuid: string;
  userId: number;
  triggerAt: string;
  firedAt?: string | null;
  note?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateReminderBody {
  triggerAt: string; // ISO
  note?: string;
}

export const remindersApi = {
  listForTask: (taskUuid: string) =>
    apiClient.get<Reminder[]>(`/tasks/${taskUuid}/reminders`),
  listForUser: (upcoming?: boolean) =>
    apiClient.get<Reminder[]>(`/reminders${upcoming ? '?upcoming=true' : ''}`),
  create: (taskUuid: string, body: CreateReminderBody) =>
    apiClient.post<Reminder>(`/tasks/${taskUuid}/reminders`, body),
  remove: (uuid: string) => apiClient.delete<void>(`/reminders/${uuid}`),
};
