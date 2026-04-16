import { StringField, UUIDField } from '@/common/decorators/field.decorators';

// ---------- Space DTOs ----------

export class CreateSpaceDto {
  @UUIDField({ optional: true })
  workspaceUuid?: string;

  @StringField({ maxLength: 120 })
  name!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @StringField({ optional: true, maxLength: 32 })
  icon?: string;
}

export class UpdateSpaceDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @StringField({ optional: true, maxLength: 32 })
  icon?: string;
}

// ---------- Folder DTOs ----------

export class CreateFolderDto {
  @StringField({ maxLength: 120 })
  name!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;
}

export class UpdateFolderDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;
}
