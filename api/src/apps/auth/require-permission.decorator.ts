import { SetMetadata } from '@nestjs/common';
import { PermissionKey } from '@/common/enums/permission.enums';

export const REQUIRE_PERMISSION_KEY = 'requirePermission';

export const RequirePermission = (key: PermissionKey) =>
  SetMetadata(REQUIRE_PERMISSION_KEY, key);
