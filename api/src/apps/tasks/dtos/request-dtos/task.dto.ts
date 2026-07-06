import {
  BooleanField,
  DateField,
  EnumField,
  HtmlField,
  IsInField,
  NestedField,
  NumberField,
  StringField,
  UUIDField,
} from '@/common/decorators/field.decorators';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import {
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';
import { ValidateIf } from 'class-validator';

export class TaskRecurrenceDto {
  @IsInField({ values: ['DAILY', 'WEEKLY', 'MONTHLY'] as const })
  freq!: 'DAILY' | 'WEEKLY' | 'MONTHLY';

  @NumberField({ int: true, min: 1, max: 365 })
  interval!: number;
}

export class CreateTaskLifecycleStepDto {
  @UUIDField()
  stepUuid!: string;

  @UUIDField({ each: true, optional: true })
  assigneeUuids?: string[];

  @NumberField({ optional: true, int: true, min: 0, max: 525960 })
  estimatedMinutes?: number;
}

export class CreateTaskDto {
  @UUIDField()
  projectUuid!: string;

  @UUIDField({ optional: true })
  boardColumnUuid?: string;

  @UUIDField({ optional: true })
  projectListUuid?: string;

  @StringField({ maxLength: 300 })
  title!: string;

  @HtmlField({ optional: true, maxLength: 50_000 })
  description?: string;

  @EnumField(() => TaskType, { optional: true })
  type?: TaskType;

  @EnumField(() => TaskPriority, { optional: true })
  priority?: TaskPriority;

  @UUIDField({ optional: true })
  assigneeUuid?: string;

  @UUIDField({ each: true, optional: true })
  assigneeUuids?: string[];

  @UUIDField({ optional: true })
  creatorUuid?: string;

  @UUIDField({ optional: true })
  parentTaskUuid?: string;

  @DateField({ optional: true })
  dueDate?: Date;

  @DateField({ optional: true })
  startDate?: Date;

  @NumberField({ optional: true, int: true, min: 0, max: 525960 })
  estimatedMinutes?: number;

  @NestedField({ optional: true, isArray: true, type: () => CreateTaskLifecycleStepDto })
  lifecycleSteps?: CreateTaskLifecycleStepDto[];
}

export class UpdateTaskDto {
  @UUIDField({ optional: true })
  boardColumnUuid?: string;

  @UUIDField({ optional: true })
  projectListUuid?: string;

  @StringField({ optional: true, maxLength: 300 })
  title?: string;

  @HtmlField({ optional: true, maxLength: 50_000 })
  description?: string;

  @EnumField(() => TaskPriority, { optional: true })
  priority?: TaskPriority;

  @EnumField(() => TaskOverallStatus, { optional: true })
  overallStatus?: TaskOverallStatus;

  @UUIDField({ optional: true, nullable: true })
  parentTaskUuid?: string | null;

  @DateField({ optional: true })
  dueDate?: Date;

  @DateField({ optional: true })
  startDate?: Date;

  @NestedField({ optional: true, type: () => TaskRecurrenceDto })
  recurrence?: TaskRecurrenceDto | null;
}

export class MoveTaskDto {
  @UUIDField({ optional: true })
  boardColumnUuid?: string;

  @UUIDField({ optional: true })
  beforeUuid?: string;

  @UUIDField({ optional: true })
  afterUuid?: string;

  /**
   * Atomic reparent: when provided, sets the task's parent before computing
   * position among target siblings. Explicit `null` unparents (promotes to
   * top level). `undefined` leaves the parent untouched.
   */
  @ValidateIf((_o, v) => v !== null)
  @UUIDField({ optional: true })
  parentTaskUuid?: string | null;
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
  assigneeUuid?: string;

  @UUIDField({ optional: true })
  parentTaskUuid?: string;

  @BooleanField({ optional: true })
  topLevelOnly?: boolean;

  @BooleanField({ optional: true })
  isBlocked?: boolean;

  @BooleanField({ optional: true })
  isInReview?: boolean;

  @UUIDField({ optional: true })
  projectUuid?: string;

  @StringField({ optional: true })
  q?: string;
}

export class BulkUpdateTasksDto {
  @UUIDField({ each: true, arrayMaxSize: 500 })
  uuids!: string[];

  @NestedField({ type: () => UpdateTaskDto })
  patch!: UpdateTaskDto;
}

export class CreateCommentDto {
  @HtmlField({ maxLength: 50_000 })
  content!: string;

  @UUIDField({ optional: true })
  authorUuid?: string;
}

export class UpdateCommentDto {
  @HtmlField({ maxLength: 50_000 })
  content!: string;
}

// -----------------------------------------------------------------------
// Checklists
// -----------------------------------------------------------------------
export class CreateChecklistDto {
  @StringField({ maxLength: 200 })
  name!: string;
}

export class CreateChecklistItemDto {
  @StringField({ maxLength: 500 })
  name!: string;

  @UUIDField({ optional: true })
  assigneeUuid?: string;
}

export class UpdateChecklistItemDto {
  @StringField({ optional: true, maxLength: 500 })
  name?: string;

  @BooleanField({ optional: true })
  resolved?: boolean;

  @UUIDField({ optional: true, nullable: true })
  assigneeUuid?: string | null;
}

// -----------------------------------------------------------------------
// Relationships (linked tasks)
// -----------------------------------------------------------------------
export class CreateRelationshipDto {
  @UUIDField()
  targetTaskUuid!: string;

  @IsInField({ values: ['RELATES_TO', 'DUPLICATES'] as const, optional: true })
  kind?: 'RELATES_TO' | 'DUPLICATES';

  @StringField({ optional: true, maxLength: 64 })
  label?: string;
}

export class BulkRemoveTasksDto {
  @UUIDField({ each: true, arrayMaxSize: 500 })
  uuids!: string[];
}

export class BulkMoveTasksDto {
  @UUIDField({ each: true, arrayMaxSize: 500 })
  uuids!: string[];

  /** New parent task UUID, or explicit null to promote all to top level. */
  @ValidateIf((_o, v) => v !== null)
  @UUIDField({ optional: true })
  parentTaskUuid?: string | null;
}

export class CreateDependencyDto {
  @UUIDField()
  successorUuid!: string;

  @StringField({ optional: true })
  dependencyType?: string;

  @NumberField({ optional: true, int: true, min: 0 })
  lagMinutes?: number;
}

// -----------------------------------------------------------------------
// Watchers
// -----------------------------------------------------------------------
export class AddWatcherDto {
  @UUIDField()
  userUuid!: string;
}

export class TransitionTaskDto {
  @StringField()
  toStep!: string;

  @BooleanField({ optional: true })
  override?: boolean;
}
