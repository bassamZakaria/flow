import {
  BooleanField,
  DateField,
  EnumField,
  NumberField,
  StringField,
  UUIDField,
} from '@/common/decorators/field.decorators';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import {
  LifecycleStepKey,
  PhaseType,
  TaskOverallStatus,
  TaskPriority,
  TaskType,
} from '@/common/enums/domain.enums';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class TaskRecurrenceDto {
  @IsIn(['DAILY', 'WEEKLY', 'MONTHLY'])
  freq!: 'DAILY' | 'WEEKLY' | 'MONTHLY';

  @IsInt()
  @Min(1)
  @Max(365)
  interval!: number;
}

export class CreateTaskLifecycleStepDto {
  @EnumField(() => LifecycleStepKey)
  stepKey!: LifecycleStepKey;

  @UUIDField({ optional: true })
  assigneeUuid?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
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

  @StringField({ optional: true })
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

  @IsOptional()
  @IsInt()
  @Min(0)
  estimatedMinutes?: number;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => CreateTaskLifecycleStepDto)
  lifecycleSteps?: CreateTaskLifecycleStepDto[];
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

  @UUIDField({ optional: true })
  assigneeUuid?: string;

  @UUIDField({ each: true, optional: true })
  assigneeUuids?: string[];

  @UUIDField({ optional: true, nullable: true })
  parentTaskUuid?: string | null;

  @DateField({ optional: true })
  dueDate?: Date;

  @DateField({ optional: true })
  startDate?: Date;

  @IsOptional()
  @ValidateNested()
  @Type(() => TaskRecurrenceDto)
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
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUUID('4')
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

  @EnumField(() => PhaseType, { optional: true })
  phase?: PhaseType;

  @UUIDField({ optional: true })
  projectUuid?: string;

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

  @IsIn(['RELATES_TO', 'DUPLICATES'])
  @IsOptional()
  kind?: 'RELATES_TO' | 'DUPLICATES';

  @StringField({ optional: true, maxLength: 64 })
  label?: string;
}

export class BulkRemoveTasksDto {
  @IsUUID('4', { each: true })
  uuids!: string[];
}

export class BulkMoveTasksDto {
  @IsUUID('4', { each: true })
  uuids!: string[];

  /** New parent task UUID, or explicit null to promote all to top level. */
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUUID('4')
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

export class BounceFromDemoDto {
  @StringField({ optional: true, maxLength: 2000 })
  feedback?: string;
}
