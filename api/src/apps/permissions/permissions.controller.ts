import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { PermissionsService } from './permissions.service';
import { UpdatePermissionsDto } from './dto/update-permissions.dto';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { WorkspaceRole } from '@/common/enums/domain.enums';

@Controller('workspaces/:workspaceUuid/permissions')
export class PermissionsController {
  constructor(private readonly service: PermissionsService) {}

  @Get()
  @MinRole(WorkspaceRole.Admin)
  async get(@Param('workspaceUuid') workspaceUuid: string) {
    return { matrix: await this.service.getMatrix(workspaceUuid) };
  }

  @Patch()
  @MinRole(WorkspaceRole.Admin)
  async update(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: UpdatePermissionsDto,
  ) {
    return { matrix: await this.service.updateMatrix(workspaceUuid, dto.updates) };
  }
}
