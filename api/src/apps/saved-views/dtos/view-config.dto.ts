import {
  BooleanField,
  IsInField,
  NestedField,
  StringField,
} from '@/common/decorators/field.decorators';

export class ViewFiltersDto {
  @StringField({ optional: true, allowEmpty: true }) q?: string;
  @StringField({ optional: true, allowEmpty: true }) status?: string;
  @StringField({ optional: true, allowEmpty: true }) priority?: string;
  @StringField({ optional: true, allowEmpty: true }) type?: string;
  @StringField({ optional: true, allowEmpty: true }) phase?: string;
  @StringField({ optional: true, allowEmpty: true }) assignee?: string;
  @BooleanField({ optional: true }) meMode?: boolean;
}

export class ViewSortDto {
  @StringField() field!: string;
  @IsInField({ values: ['ASC', 'DESC'] as const }) order!: 'ASC' | 'DESC';
}

export class ViewConfigDto {
  @NestedField({ type: () => ViewFiltersDto })
  filters!: ViewFiltersDto;

  @NestedField({ type: () => ViewSortDto })
  sort!: ViewSortDto;

  @IsInField({
    values: ['', 'overallStatus', 'priority', 'type', 'assignee'] as const,
  })
  groupBy!: '' | 'overallStatus' | 'priority' | 'type' | 'assignee';

  @StringField({ optional: true, each: true, allowEmpty: true })
  columns?: string[];

  @StringField({ optional: true, allowEmpty: true }) boardGroupKey?: string;
  @StringField({ optional: true, allowEmpty: true }) calendarDateField?: string;
}

export const EMPTY_CONFIG: ViewConfigDto = {
  filters: {},
  sort: { field: 'position', order: 'ASC' },
  groupBy: '',
};
