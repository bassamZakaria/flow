import { Transform } from 'class-transformer';
import { EnumField, NumberField, StringField } from '@/common/decorators/field.decorators';
import { SortDirection } from '../enums/sort-direction.enum';

export class PaginationDto {
  @NumberField({ optional: true, int: true, min: 1, default: 1 })
  page: number = 1;

  @NumberField({ optional: true, int: true, min: 1, max: 200, default: 25 })
  pageSize: number = 25;

  @StringField({ optional: true, allowEmpty: true })
  sort?: string;

  @Transform(({ value }) => typeof value === 'string' ? value.toUpperCase() : value)
  @EnumField(() => SortDirection, { optional: true })
  order?: SortDirection;

  get skip(): number {
    return (this.page - 1) * this.pageSize;
  }

  get take(): number {
    return this.pageSize;
  }
}
