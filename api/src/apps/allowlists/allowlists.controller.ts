import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { AllowlistsService } from './allowlists.service';
import { AllowlistResourceType } from '@/common/enums/allowlist.enums';
import { AddAllowlistDomainDto } from './dto/add-allowlist-domain.dto';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';

@Controller()
export class AllowlistsController {
  constructor(private readonly service: AllowlistsService) {}

  // -- Spaces
  @Get('spaces/:uuid/allowlist')
  @MinRole(WorkspaceRole.Admin)
  listSpace(@Param('uuid') uuid: string) {
    return this.service
      .list(AllowlistResourceType.Space, uuid)
      .then((rows) => ({ domains: rows }));
  }

  @Post('spaces/:uuid/allowlist')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  addSpace(@Param('uuid') uuid: string, @Body() dto: AddAllowlistDomainDto) {
    return this.service.add(AllowlistResourceType.Space, uuid, dto.domain);
  }

  @Delete('spaces/:uuid/allowlist/:domainUuid')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  async removeSpace(
    @Param('uuid') uuid: string,
    @Param('domainUuid') domainUuid: string,
  ) {
    await this.service.remove(AllowlistResourceType.Space, uuid, domainUuid);
    return { ok: true };
  }

  // -- Projects
  @Get('projects/:uuid/allowlist')
  @MinRole(WorkspaceRole.Admin)
  listProject(@Param('uuid') uuid: string) {
    return this.service
      .list(AllowlistResourceType.Project, uuid)
      .then((rows) => ({ domains: rows }));
  }

  @Post('projects/:uuid/allowlist')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  addProject(@Param('uuid') uuid: string, @Body() dto: AddAllowlistDomainDto) {
    return this.service.add(AllowlistResourceType.Project, uuid, dto.domain);
  }

  @Delete('projects/:uuid/allowlist/:domainUuid')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  async removeProject(
    @Param('uuid') uuid: string,
    @Param('domainUuid') domainUuid: string,
  ) {
    await this.service.remove(AllowlistResourceType.Project, uuid, domainUuid);
    return { ok: true };
  }

  // -- Lists
  @Get('lists/:uuid/allowlist')
  @MinRole(WorkspaceRole.Admin)
  listList(@Param('uuid') uuid: string) {
    return this.service
      .list(AllowlistResourceType.List, uuid)
      .then((rows) => ({ domains: rows }));
  }

  @Post('lists/:uuid/allowlist')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  addList(@Param('uuid') uuid: string, @Body() dto: AddAllowlistDomainDto) {
    return this.service.add(AllowlistResourceType.List, uuid, dto.domain);
  }

  @Delete('lists/:uuid/allowlist/:domainUuid')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  async removeList(
    @Param('uuid') uuid: string,
    @Param('domainUuid') domainUuid: string,
  ) {
    await this.service.remove(AllowlistResourceType.List, uuid, domainUuid);
    return { ok: true };
  }
}
