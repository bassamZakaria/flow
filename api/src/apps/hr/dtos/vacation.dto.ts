import { DateField, EnumField, StringField, UUIDField } from '@/common/decorators/field.decorators';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { VacationStatus, VacationType } from '@/data-service/entities/hr/vacation-request.entity';

export class CreateVacationRequestDto {
  @UUIDField()
  requesterUuid!: string;

  @EnumField(() => VacationType)
  type!: VacationType;

  @DateField()
  startDate!: Date;

  @DateField()
  endDate!: Date;

  @StringField({ optional: true, maxLength: 1000 })
  reason?: string;
}

export class UpdateVacationRequestDto {
  @EnumField(() => VacationType, { optional: true })
  type?: VacationType;

  @DateField({ optional: true })
  startDate?: Date;

  @DateField({ optional: true })
  endDate?: Date;

  @StringField({ optional: true, maxLength: 1000 })
  reason?: string;
}

export class DecideVacationDto {
  @UUIDField()
  deciderUuid!: string;

  @StringField({ optional: true, maxLength: 500 })
  note?: string;
}

export class ListVacationRequestsDto extends PaginationDto {
  @UUIDField({ optional: true })
  requesterUuid?: string;

  @EnumField(() => VacationStatus, { optional: true })
  status?: VacationStatus;

  @EnumField(() => VacationType, { optional: true })
  type?: VacationType;

  @DateField({ optional: true })
  from?: Date;

  @DateField({ optional: true })
  to?: Date;
}

export class CalendarRangeDto {
  @DateField()
  from!: Date;

  @DateField()
  to!: Date;

  @EnumField(() => VacationType, { optional: true })
  type?: VacationType;
}
