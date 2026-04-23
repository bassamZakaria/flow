import { Type } from 'class-transformer';
import { IsArray, IsIn, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { BooleanField, StringField } from '@/common/decorators/field.decorators';
import { ViewConfigDto } from './view-config.dto';

export type ViewTypeLiteral = 'board' | 'list' | 'gantt' | 'calendar';

export class CreateSavedViewDto {
  @StringField({ maxLength: 120 })
  name!: string;

  @IsIn(['board', 'list', 'gantt', 'calendar'])
  viewType!: ViewTypeLiteral;

  @ValidateNested() @Type(() => ViewConfigDto) @IsOptional()
  config?: ViewConfigDto;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 40 })
  icon?: string;

  @StringField({ optional: true, maxLength: 20 })
  color?: string;

  @IsIn(['private', 'shared']) @IsOptional()
  visibility?: 'private' | 'shared';

  @BooleanField({ optional: true })
  isPinned?: boolean;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}

export class UpdateSavedViewDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @IsIn(['board', 'list', 'gantt', 'calendar']) @IsOptional()
  viewType?: ViewTypeLiteral;

  @ValidateNested() @Type(() => ViewConfigDto) @IsOptional()
  config?: ViewConfigDto;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 40 })
  icon?: string;

  @StringField({ optional: true, maxLength: 20 })
  color?: string;

  @IsIn(['private', 'shared']) @IsOptional()
  visibility?: 'private' | 'shared';

  @BooleanField({ optional: true })
  isPinned?: boolean;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}

export class ReorderSavedViewsDto {
  @IsArray()
  @IsUUID('4', { each: true })
  orderedUuids!: string[];
}
