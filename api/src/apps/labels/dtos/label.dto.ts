import { StringField } from '@/common/decorators/field.decorators';

export class CreateLabelDto {
  @StringField({ maxLength: 64 })
  name!: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;
}

export class UpdateLabelDto {
  @StringField({ optional: true, maxLength: 64 })
  name?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;
}
