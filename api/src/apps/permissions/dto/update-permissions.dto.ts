import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsBoolean, IsEnum, ValidateNested } from 'class-validator';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { PermissionKey } from '@/common/enums/permission.enums';

export class PermissionUpdateItem {
  @IsEnum(WorkspaceRole) role!: WorkspaceRole;
  @IsEnum(PermissionKey) permissionKey!: PermissionKey;
  @IsBoolean() enabled!: boolean;
}

export class UpdatePermissionsDto {
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PermissionUpdateItem)
  updates!: PermissionUpdateItem[];
}
