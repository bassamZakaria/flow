import { DateField, StringField, UUIDField } from '@/common/decorators/field.decorators';
import { PaginationDto } from '@/common/dtos/pagination.dto';

export class StartTimerDto {
  @UUIDField()
  taskUuid!: string;

  @StringField({ optional: true, maxLength: 40 })
  lifecycleStepKey?: string;

  @StringField({ optional: true, maxLength: 50 })
  category?: string;

  @UUIDField()
  userUuid!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;
}

export class CreateManualEntryDto {
  @UUIDField()
  taskUuid!: string;

  @StringField({ optional: true, maxLength: 40 })
  lifecycleStepKey?: string;

  @StringField({ optional: true, maxLength: 50 })
  category?: string;

  @UUIDField()
  userUuid!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @DateField()
  startTime!: Date;

  @DateField()
  endTime!: Date;
}

export class UpdateTimeEntryDto {
  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @DateField({ optional: true })
  startTime?: Date;

  @DateField({ optional: true })
  endTime?: Date;
}

export class ListTimeEntriesDto extends PaginationDto {
  @UUIDField()
  workspaceUuid!: string;

  @UUIDField({ optional: true })
  taskUuid?: string;

  @UUIDField({ optional: true })
  userUuid?: string;

  @DateField({ optional: true })
  from?: Date;

  @DateField({ optional: true })
  to?: Date;
}

export class RunningTimerQueryDto {
  @UUIDField({ optional: true })
  userUuid?: string;
}

export class ReportSummaryDto {
  @UUIDField()
  workspaceUuid!: string;

  @DateField({ optional: true })
  from?: Date;

  @DateField({ optional: true })
  to?: Date;

  @StringField({ optional: true })
  groupBy?: 'task' | 'user' | 'day';
}

export class EstimatesVsActualsDto {
  @UUIDField()
  workspaceUuid!: string;

  @UUIDField({ optional: true })
  projectUuid?: string;

  @DateField({ optional: true })
  from?: Date;

  @DateField({ optional: true })
  to?: Date;
}

export class TimesheetWeeklyDto {
  @UUIDField()
  workspaceUuid!: string;

  @DateField()
  weekStart!: Date;

  @UUIDField({ optional: true })
  userUuid?: string;
}
