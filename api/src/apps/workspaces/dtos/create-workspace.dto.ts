import { StringField, UUIDField } from '@/common/decorators/field.decorators';

export class CreateWorkspaceDto {
  @StringField({ maxLength: 120 })
  name!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, minLength: 2, maxLength: 60 })
  slug?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @StringField({ optional: true, maxLength: 64 })
  icon?: string;

  @UUIDField()
  ownerUuid!: string;
}
