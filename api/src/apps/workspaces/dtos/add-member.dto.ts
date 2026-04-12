import { EnumField, UUIDField } from '@/common/decorators/field.decorators';
import { WorkspaceRole } from '@/common/enums/domain.enums';

export class AddMemberDto {
  @UUIDField()
  userUuid!: string;

  @EnumField(() => WorkspaceRole)
  role!: WorkspaceRole;
}

export class UpdateMemberRoleDto {
  @EnumField(() => WorkspaceRole)
  role!: WorkspaceRole;
}
