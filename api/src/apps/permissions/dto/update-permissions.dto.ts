import {
  BooleanField,
  EnumField,
  NestedField,
} from '@/common/decorators/field.decorators';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';

export class PermissionUpdateItem {
  @EnumField(() => WorkspaceRole) role!: WorkspaceRole;
  @EnumField(() => PermissionKey) permissionKey!: PermissionKey;
  @BooleanField() enabled!: boolean;
}

export class UpdatePermissionsDto {
  @NestedField({
    isArray: true,
    arrayMinSize: 1,
    type: () => PermissionUpdateItem,
  })
  updates!: PermissionUpdateItem[];
}
