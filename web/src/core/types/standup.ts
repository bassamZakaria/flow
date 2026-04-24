export interface StandupAutoNarrative {
  yesterday: string;
  today: string;
  blockers: string;
}

export interface StandupTimeEntry {
  taskTitle: string;
  taskNumber: number;
  projectKey: string;
  durationMinutes: number;
  description: string | null;
}

export interface StandupActiveTask {
  uuid: string;
  title: string;
  taskNumber: number;
  projectKey: string;
  status: string;
  priority: string;
  dueDate: string | null;
  estimatedMinutes: number;
}

export interface StandupDatedTask {
  uuid: string;
  title: string;
  taskNumber: number;
  projectKey: string;
  dueDate: string;
}

export interface StandupMissingTask {
  uuid: string;
  title: string;
  missing: string[];
}

export interface StandupMember {
  user: { uuid: string; firstName: string; lastName: string; email: string };
  totalMinutes: number;
  entries: StandupTimeEntry[];
  activeTasks: StandupActiveTask[];
  overdueTasks: StandupDatedTask[];
  todayTasks: StandupDatedTask[];
  missingDataTasks: StandupMissingTask[];
  suggestions: StandupAutoNarrative;
}

export interface StandupSquadSummary {
  uuid: string;
  name: string;
  color: string;
  lead: { uuid: string; firstName: string; lastName: string } | null;
  memberUuids: string[];
}

export interface StandupMemberSummary {
  userUuid: string;
  firstName: string;
  lastName: string;
  totalMinutes: number;
  squadName: string | null;
  isLead: boolean;
}

export interface StandupThresholdBuckets {
  thresholdMinutes: number;
  underThreshold: StandupMemberSummary[];
  zeroLogs: StandupMemberSummary[];
  met: StandupMemberSummary[];
}

export interface StandupConsolidatedAsk {
  kind: 'log-time' | 'reconcile-clickup' | 'dedupe-parents' | 'estimate-schedule';
  userUuid: string | null;
  userName: string | null;
  message: string;
  taskUuids: string[];
}

export interface StandupData {
  reportDate: string;
  dayName: string;
  fullDate: string;
  members: StandupMember[];
  totalMinutes: number;
  totalMembers: number;
  totalOverdue: number;
  totalTasksCompleted: number;
  squads: StandupSquadSummary[];
  thresholdBuckets: StandupThresholdBuckets;
  topHours: StandupMemberSummary[];
  consolidatedAsks: StandupConsolidatedAsk[];
}

export interface StandupHistoryItem {
  uuid: string;
  reportDate: string;
  generatedAt: string;
  totalMembers: number;
  totalMinutesLogged: number;
  totalOverdue: number;
}

export interface StandupHistoryBatchItem {
  uuid: string;
  reportDate: string;
  totalMembers: number;
  totalMinutesLogged: number;
  totalTasksCompleted: number;
  totalOverdue: number;
  perMember: Array<{
    userUuid: string;
    firstName: string;
    lastName: string;
    totalMinutes: number;
    overdueCount: number;
    completedCount: number;
  }>;
}

export type StandupViewMode = 'team' | 'focus' | 'blockers' | 'timeline' | 'compare';
