import {
  DateField,
  EnumField,
  NumberField,
  StringField,
  UUIDField,
} from '@/common/decorators/field.decorators';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import {
  TaskDoneStatus,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';

export class CreateTaskDto {
  @UUIDField()
  projectUuid!: string;

  @UUIDField({ optional: true })
  boardColumnUuid?: string;

  @UUIDField({ optional: true })
  projectListUuid?: string;

  @StringField({ maxLength: 300 })
  title!: string;

  @StringField({ optional: true })
  description?: string;

  @EnumField(() => TaskType, { optional: true })
  type?: TaskType;

  @EnumField(() => TaskPriority, { optional: true })
  priority?: TaskPriority;

  @UUIDField({ optional: true })
  assigneeUuid?: string;

  @UUIDField({ optional: true })
  creatorUuid?: string;

  @UUIDField({ optional: true })
  parentTaskUuid?: string;

  @UUIDField({ each: true, optional: true })
  labelUuids?: string[];

  @DateField({ optional: true })
  dueDate?: Date;

  @DateField({ optional: true })
  startDate?: Date;
}

export class UpdateTaskDto {
  @UUIDField({ optional: true })
  boardColumnUuid?: string;

  @UUIDField({ optional: true })
  projectListUuid?: string;

  @StringField({ optional: true, maxLength: 300 })
  title?: string;

  @StringField({ optional: true })
  description?: string;

  @EnumField(() => TaskPriority, { optional: true })
  priority?: TaskPriority;

  @EnumField(() => TaskOverallStatus, { optional: true })
  overallStatus?: TaskOverallStatus;

  @EnumField(() => TaskDoneStatus, { optional: true })
  doneStatus?: TaskDoneStatus;

  @UUIDField({ optional: true })
  assigneeUuid?: string;

  @UUIDField({ each: true, optional: true })
  labelUuids?: string[];

  @DateField({ optional: true })
  dueDate?: Date;

  @DateField({ optional: true })
  startDate?: Date;
}

export class MoveTaskDto {
  @UUIDField()
  boardColumnUuid!: string;

  @UUIDField({ optional: true })
  beforeUuid?: string;

  @UUIDField({ optional: true })
  afterUuid?: string;
}

export class ListTasksDto extends PaginationDto {
  @UUIDField({ optional: true })
  boardUuid?: string;

  @UUIDField({ optional: true })
  columnUuid?: string;

  @EnumField(() => TaskOverallStatus, { optional: true })
  status?: TaskOverallStatus;

  @EnumField(() => TaskType, { optional: true })
  type?: TaskType;

  @EnumField(() => TaskPriority, { optional: true })
  priority?: TaskPriority;

  @UUIDField({ optional: true })
  labelUuid?: string;

  @StringField({ optional: true })
  q?: string;
}

export class BulkUpdateTasksDto {
  @UUIDField({ each: true })
  uuids!: string[];

  patch!: UpdateTaskDto;
}

export class CreateCommentDto {
  @StringField({ maxLength: 10_000 })
  content!: string;

  @UUIDField({ optional: true })
  authorUuid?: string;
}

export class UpdateCommentDto {
  @StringField({ maxLength: 10_000 })
  content!: string;
}

export class CreateDependencyDto {
  @UUIDField()
  successorUuid!: string;

  @StringField({ optional: true })
  dependencyType?: string;

  @NumberField({ optional: true, int: true, min: 0 })
  lagMinutes?: number;
}
