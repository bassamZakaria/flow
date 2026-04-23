import { IsBooleanString, IsIn, IsOptional } from 'class-validator';
import { PaginationDto } from '@/common/dtos/pagination.dto';

const TYPES = [
  'MENTION',
  'COMMENT_ON_WATCHED',
  'ASSIGNED_TO_ME',
  'STATUS_CHANGED_ON_WATCHED',
  'WATCHER_ADDED',
  'TASK_REMINDER',
  'TIMER_POMODORO_BREAK',
] as const;

export class ListNotificationsDto extends PaginationDto {
  @IsOptional()
  @IsIn(TYPES)
  type?: (typeof TYPES)[number];

  @IsOptional()
  @IsBooleanString()
  unread?: string;
}
