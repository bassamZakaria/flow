import { BooleanStringField, IsInField } from '@/common/decorators/field.decorators';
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
  @IsInField({ values: TYPES, optional: true })
  type?: (typeof TYPES)[number];

  @BooleanStringField({ optional: true })
  unread?: string;
}
