import { EnumField, StringField, UUIDField } from '@/common/decorators/field.decorators';
import { ProjectStatus } from '@/common/enums/domain.enums';

export class CreateProjectDto {
  @UUIDField()
  workspaceUuid!: string;

  @StringField({ maxLength: 120 })
  name!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ minLength: 1, maxLength: 16 })
  key!: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;

  @EnumField(() => ProjectStatus, { optional: true })
  status?: ProjectStatus;

  @UUIDField({ optional: true })
  createdByUuid?: string;

  @UUIDField({ optional: true })
  spaceUuid?: string;

  @UUIDField({ optional: true })
  folderUuid?: string;
}
