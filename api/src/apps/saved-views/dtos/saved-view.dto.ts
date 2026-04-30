import {
  BooleanField,
  IsInField,
  NestedField,
  StringField,
  UUIDField,
} from '@/common/decorators/field.decorators';
import { ViewConfigDto } from './view-config.dto';

export type ViewTypeLiteral = 'board' | 'list' | 'gantt' | 'calendar';

export class CreateSavedViewDto {
  @StringField({ maxLength: 120 })
  name!: string;

  @IsInField({ values: ['board', 'list', 'gantt', 'calendar'] as const })
  viewType!: ViewTypeLiteral;

  @NestedField({ optional: true, type: () => ViewConfigDto })
  config?: ViewConfigDto;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 40 })
  icon?: string;

  @StringField({ optional: true, maxLength: 20 })
  color?: string;

  @IsInField({ values: ['private', 'shared'] as const, optional: true })
  visibility?: 'private' | 'shared';

  @BooleanField({ optional: true })
  isPinned?: boolean;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}

export class UpdateSavedViewDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @IsInField({ values: ['board', 'list', 'gantt', 'calendar'] as const, optional: true })
  viewType?: ViewTypeLiteral;

  @NestedField({ optional: true, type: () => ViewConfigDto })
  config?: ViewConfigDto;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 40 })
  icon?: string;

  @StringField({ optional: true, maxLength: 20 })
  color?: string;

  @IsInField({ values: ['private', 'shared'] as const, optional: true })
  visibility?: 'private' | 'shared';

  @BooleanField({ optional: true })
  isPinned?: boolean;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}

export class ReorderSavedViewsDto {
  @UUIDField({ each: true })
  orderedUuids!: string[];
}
