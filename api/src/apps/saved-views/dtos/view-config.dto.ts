import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, ValidateNested } from 'class-validator';

export class ViewFiltersDto {
  @IsString() @IsOptional() q?: string;
  @IsString() @IsOptional() status?: string;
  @IsString() @IsOptional() priority?: string;
  @IsString() @IsOptional() type?: string;
  @IsString() @IsOptional() phase?: string;
  @IsString() @IsOptional() assignee?: string;
  @IsBoolean() @IsOptional() meMode?: boolean;
}

export class ViewSortDto {
  @IsString() field!: string;
  @IsIn(['ASC', 'DESC']) order!: 'ASC' | 'DESC';
}

export class ViewConfigDto {
  @ValidateNested() @Type(() => ViewFiltersDto) @IsObject()
  filters!: ViewFiltersDto;

  @ValidateNested() @Type(() => ViewSortDto) @IsObject()
  sort!: ViewSortDto;

  @IsString()
  @IsIn(['', 'overallStatus', 'priority', 'type', 'assignee'])
  groupBy!: '' | 'overallStatus' | 'priority' | 'type' | 'assignee';

  @IsArray() @IsString({ each: true }) @IsOptional()
  columns?: string[];

  @IsString() @IsOptional() boardGroupKey?: string;
  @IsString() @IsOptional() calendarDateField?: string;
}

export const EMPTY_CONFIG: ViewConfigDto = {
  filters: {},
  sort: { field: 'position', order: 'ASC' },
  groupBy: '',
};
