import { BooleanField, StringField } from '@/common/decorators/field.decorators';

export class CreateSavedViewDto {
  @StringField({ maxLength: 100 })
  name!: string;

  @StringField()
  filters!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 20 })
  icon?: string;

  @StringField({ optional: true, maxLength: 10 })
  color?: string;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}

export class UpdateSavedViewDto {
  @StringField({ optional: true, maxLength: 100 })
  name?: string;

  @StringField({ optional: true })
  filters?: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 20 })
  icon?: string;

  @StringField({ optional: true, maxLength: 10 })
  color?: string;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}
