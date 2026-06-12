import { StringField, UUIDField } from '@/common/decorators/field.decorators';

export class CreateMappingDto {
  @StringField({ maxLength: 64 })
  clickupListId!: string;

  @StringField({ maxLength: 255 })
  clickupListName!: string;

  @UUIDField({ optional: true })
  projectUuid?: string;
}
