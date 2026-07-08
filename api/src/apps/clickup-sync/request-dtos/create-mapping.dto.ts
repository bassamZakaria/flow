import { StringField, UUIDField } from '@/common/decorators/field.decorators';

export class CreateMappingDto {
  @StringField({ maxLength: 64 })
  clickupListId!: string;

  @StringField({ maxLength: 255 })
  clickupListName!: string;

  @UUIDField({ optional: true })
  projectUuid?: string;

  /**
   * Optional rename for the new Flow project (only used when projectUuid is
   * absent). Defaults to the ClickUp list name. Capped at the project.name
   * column width (varchar(120)).
   */
  @StringField({ optional: true, maxLength: 120 })
  projectName?: string;
}
