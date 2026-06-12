import {
  DateField,
  NumberField,
  UUIDField,
} from '@/common/decorators/field.decorators';

export class ListDemoSessionsDto {
  @UUIDField()
  workspaceUuid!: string;

  @UUIDField({ optional: true })
  projectUuid?: string;

  @UUIDField({ optional: true })
  concludedByUuid?: string;

  @DateField({ optional: true })
  dateFrom?: Date;

  @DateField({ optional: true })
  dateTo?: Date;

  @NumberField({ optional: true, int: true, min: 1 })
  page?: number;

  @NumberField({ optional: true, int: true, min: 1, max: 200 })
  pageSize?: number;
}
