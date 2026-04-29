export interface DemoSessionTaskDto {
  uuid: string;
  taskUuid: string;
  taskTitle: string;
  durationMinutes: number;
  taskNote: string | null;
  timeEntryUuid: string | null;
  taskCommentUuid: string | null;
}

export interface DemoSessionSummaryDto {
  uuid: string;
  projectUuid: string;
  projectName: string;
  title: string;
  heldAt: string;
  totalDurationMinutes: number;
  taskCount: number;
  concludedByUuid: string | null;
  concludedByName: string | null;
  concludedAt: string;
}

export interface DemoSessionDetailDto extends DemoSessionSummaryDto {
  sessionNote: string | null;
  tasks: DemoSessionTaskDto[];
}

export interface PagedDemoSessionsDto {
  items: DemoSessionSummaryDto[];
  total: number;
  page: number;
  pageSize: number;
}
