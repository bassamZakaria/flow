import { apiClient } from '@/core/api/client';
import { ChecklistItem, Task, TaskChecklist, TaskComment, TaskDependency, TaskRelationship, User } from '@/core/types/domain';
import { Paginated } from '@/core/types/api';

export interface ListTasksParams {
  [key: string]: unknown;
  boardUuid?: string;
  columnUuid?: string;
  status?: string;
  type?: string;
  priority?: string;
  phase?: string;
  assigneeUuid?: string;
  parentTaskUuid?: string;
  topLevelOnly?: boolean;
  isBlocked?: boolean;
  isInReview?: boolean;
  projectUuid?: string;
  q?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
  order?: string;
}

export interface PresetCounts {
  myOpen: number;
  overdue: number;
  inReview: number;
  blocked: number;
  recentlyUpdated: number;
}

export type UpdateTaskBody = Omit<Partial<Task>, 'recurrence' | 'assigneeId' | 'assignee' | 'allAssigneeIds'> & {
  projectListUuid?: string;
  parentTaskUuid?: string | null;
  recurrence?: { freq: 'DAILY' | 'WEEKLY' | 'MONTHLY'; interval: number } | null;
};

export interface GlobalSearchResult {
  tasks: Array<{
    uuid: string;
    title: string;
    taskNumber: number;
    projectKey: string;
    projectUuid: string;
    type: string;
    overallStatus: string;
    priority: string;
  }>;
  projects: Array<{
    uuid: string;
    name: string;
    key: string;
  }>;
  comments: Array<{
    uuid: string;
    excerpt: string;
    taskUuid: string;
    taskTitle: string;
    taskNumber: number;
    projectKey: string;
    projectUuid: string;
    createdAt: string;
  }>;
}

export const tasksApi = {
  globalSearch: (workspaceUuid: string, q: string) =>
    apiClient.get<GlobalSearchResult>(`/workspaces/${workspaceUuid}/search`, { q }),
  listForProject: (projectUuid: string, params?: ListTasksParams) =>
    apiClient.get<Paginated<Task>>(
      `/projects/${projectUuid}/tasks`,
      params as Record<string, unknown> | undefined,
    ),
  listForWorkspace: (workspaceUuid: string, params?: ListTasksParams) =>
    apiClient.get<Paginated<Task>>(
      `/workspaces/${workspaceUuid}/tasks`,
      params as Record<string, unknown> | undefined,
    ),
  presetCountsForProject: (projectUuid: string) =>
    apiClient.get<PresetCounts>(`/projects/${projectUuid}/tasks/preset-counts`),
  presetCountsForWorkspace: (workspaceUuid: string) =>
    apiClient.get<PresetCounts>(`/workspaces/${workspaceUuid}/tasks/preset-counts`),
  get: (uuid: string) => apiClient.get<Task & Record<string, unknown>>(`/tasks/${uuid}`),
  create: (body: {
    projectUuid: string;
    title: string;
    description?: string;
    type?: string;
    priority?: string;
    boardColumnUuid?: string;
    assigneeUuid?: string;
    projectListUuid?: string;
    creatorUuid?: string;
    parentTaskUuid?: string;
    estimatedMinutes?: number;
    lifecycleSteps?: Array<{
      stepUuid: string;
      assigneeUuids?: string[];
      estimatedMinutes?: number;
    }>;
  }) => apiClient.post<Task>('/tasks', body),
  update: (uuid: string, body: UpdateTaskBody) => apiClient.patch<Task>(`/tasks/${uuid}`, body),
  remove: (uuid: string) => apiClient.delete<void>(`/tasks/${uuid}`),
  restore: (uuid: string) => apiClient.post<Task>(`/tasks/${uuid}/restore`, {}),
  listTrash: (projectUuid: string) =>
    apiClient.get<Task[]>(`/projects/${projectUuid}/trash`),
  move: (uuid: string, body: { boardColumnUuid?: string; beforeUuid?: string; afterUuid?: string; parentTaskUuid?: string | null }) =>
    apiClient.post<Task>(`/tasks/${uuid}/move`, body),
  convertToEpic: (uuid: string) =>
    apiClient.post<Task>(`/tasks/${uuid}/convert-to-epic`),
  listSubtasks: (parentUuid: string) =>
    apiClient.get<Task[]>(`/tasks/${parentUuid}/subtasks`),
  // Checklists
  listChecklists: (taskUuid: string) =>
    apiClient.get<TaskChecklist[]>(`/tasks/${taskUuid}/checklists`),
  addChecklist: (taskUuid: string, name: string) =>
    apiClient.post<TaskChecklist>(`/tasks/${taskUuid}/checklists`, { name }),
  removeChecklist: (uuid: string) =>
    apiClient.delete<void>(`/checklists/${uuid}`),
  addChecklistItem: (checklistUuid: string, name: string) =>
    apiClient.post<ChecklistItem>(`/checklists/${checklistUuid}/items`, { name }),
  updateChecklistItem: (uuid: string, body: { name?: string; resolved?: boolean; assigneeUuid?: string | null }) =>
    apiClient.patch<ChecklistItem>(`/checklist-items/${uuid}`, body),
  removeChecklistItem: (uuid: string) =>
    apiClient.delete<void>(`/checklist-items/${uuid}`),
  // Relationships (linked tasks)
  listRelationships: (taskUuid: string) =>
    apiClient.get<TaskRelationship[]>(`/tasks/${taskUuid}/relationships`),
  addRelationship: (
    taskUuid: string,
    targetTaskUuid: string,
    opts?: { kind?: 'RELATES_TO' | 'DUPLICATES'; label?: string },
  ) =>
    apiClient.post<TaskRelationship>(`/tasks/${taskUuid}/relationships`, {
      targetTaskUuid,
      kind: opts?.kind,
      label: opts?.label,
    }),
  removeRelationship: (uuid: string) =>
    apiClient.delete<void>(`/relationships/${uuid}`),
  // Dependencies
  listDependencies: async (taskUuid: string) => {
    const data = await apiClient.get<{ outgoing: TaskDependency[]; incoming: TaskDependency[] }>(`/tasks/${taskUuid}/dependencies`);
    return [...data.outgoing, ...data.incoming];
  },
  addDependency: (taskUuid: string, targetTaskUuid: string, type: string) =>
    apiClient.post<TaskDependency>(`/tasks/${taskUuid}/dependencies`, { successorUuid: targetTaskUuid, dependencyType: type }),
  removeDependency: (uuid: string) =>
    apiClient.delete<void>(`/dependencies/${uuid}`),
  // Comments
  listComments: (taskUuid: string) =>
    apiClient.get<TaskComment[]>(`/tasks/${taskUuid}/comments`),
  addComment: (taskUuid: string, content: string, authorUuid?: string) =>
    apiClient.post<TaskComment>(`/tasks/${taskUuid}/comments`, { content, authorUuid }),
  updateComment: (uuid: string, content: string) =>
    apiClient.patch<TaskComment>(`/comments/${uuid}`, { content }),
  removeComment: (uuid: string) =>
    apiClient.delete<void>(`/comments/${uuid}`),
  // Watchers
  listWatchers: (taskUuid: string) =>
    apiClient.get<User[]>(`/tasks/${taskUuid}/watchers`),
  addWatcher: (taskUuid: string, userUuid: string) =>
    apiClient.post<void>(`/tasks/${taskUuid}/watchers`, { userUuid }),
  removeWatcher: (taskUuid: string, userUuid: string) =>
    apiClient.delete<void>(`/tasks/${taskUuid}/watchers/${userUuid}`),
};
