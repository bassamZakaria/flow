export type DailyPlanItemStatus = 'planned' | 'done' | 'carried' | 'dropped';

export interface DailyPlanPrLinks {
  linksByTaskUuid: Record<string, string[]>;
}

export interface DailyPlanItemDto {
  uuid: string;
  taskUuid: string | null;
  taskTitle: string;
  taskNumber: number | null;
  projectKey: string | null;
  position: number;
  plannedMinutes: number;
  estimatedMinutes: number;
  status: DailyPlanItemStatus;
  isPrivate: boolean;
  actualMinutes: number;
  isRunning: boolean;
}

export interface DailyPlanToday {
  uuid: string | null;
  planDate: string;
  userTz: string;
  committedAt: string | null;
  totalPlannedMinutes: number;
  committedTotalPlannedMinutes: number | null;
  plannedDeltaMinutes: number | null;
  workdayMinutes: number;
  items: DailyPlanItemDto[];
}
