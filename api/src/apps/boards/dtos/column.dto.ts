import { NumberField, StringField, UUIDField } from '@/common/decorators/field.decorators';

export class CreateColumnDto {
  @StringField({ maxLength: 60 })
  name!: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @NumberField({ optional: true, int: true, min: 0 })
  position?: number;

  @NumberField({ optional: true, int: true, min: 0 })
  wipLimit?: number;
}

export class UpdateColumnDto {
  @StringField({ optional: true, maxLength: 60 })
  name?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @NumberField({ optional: true, int: true, min: 0 })
  position?: number;

  @NumberField({ optional: true, int: true, min: 0 })
  wipLimit?: number;
}

export class ReorderColumnsDto {
  @UUIDField({ each: true })
  ids!: string[];
}
