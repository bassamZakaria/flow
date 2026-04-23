import { StringField, UUIDField } from '@/common/decorators/field.decorators';

export class UpdateSquadDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @UUIDField({ optional: true })
  parentUuid?: string | null;
}
