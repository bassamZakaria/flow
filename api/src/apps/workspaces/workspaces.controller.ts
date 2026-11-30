import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { WorkspacesService } from './workspaces.service';
import { CreateWorkspaceDto } from './dtos/create-workspace.dto';
import { UpdateWorkspaceDto } from './dtos/update-workspace.dto';
import { AddMemberDto, UpdateMemberRoleDto } from './dtos/add-member.dto';
import { SetMemberGithubLoginDto } from './dtos/github-author.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { MinRole, SkipWorkspaceScope, UserScoped } from '@/apps/auth/workspace-scope.guard';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';

@ApiTags('workspaces')
@Controller('workspaces')
export class WorkspacesController {
  constructor(
    private readonly workspacesService: WorkspacesService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  @Post()
  @SkipWorkspaceScope()
  create(@Body() dto: CreateWorkspaceDto, @CurrentUser() user?: AuthenticatedUser) {
    // Creating a workspace is the one entry point that pre-dates any workspace
    // membership, so it is explicitly exempt from the scope guard. The owner is
    // the authenticated caller — never a client-supplied ownerUuid.
    return this.workspacesService.create({ ...dto, ownerUuid: user?.sub ?? dto.ownerUuid });
  }

  @UserScoped()
  @Get()
  async findAll(
    @Query() dto: PaginationDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    let memberUserId: number | null | undefined = undefined;
    if (user?.sub) {
      const rows = (await this.dataSource.query(
        'SELECT id FROM "user" WHERE uuid = $1 LIMIT 1',
        [user.sub],
      )) as Array<{ id: number }>;
      memberUserId = rows[0]?.id ?? null;
    }
    return this.workspacesService.findAll(dto, memberUserId);
  }

  @Get(':uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.workspacesService.findByUuid(uuid);
  }

  @Patch(':uuid')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.SettingsEdit)
  update(@Param('uuid') uuid: string, @Body() dto: UpdateWorkspaceDto) {
    return this.workspacesService.update(uuid, dto);
  }

  @Delete(':uuid')
  @HttpCode(204)
  @MinRole(WorkspaceRole.Owner)
  async remove(@Param('uuid') uuid: string) {
    await this.workspacesService.remove(uuid);
    return null;
  }

  // ---------- Members ----------
  @Get(':uuid/members')
  listMembers(@Param('uuid') uuid: string) {
    return this.workspacesService.listMembers(uuid);
  }

  @Post(':uuid/members')
  @MinRole(WorkspaceRole.Admin)
  addMember(@Param('uuid') uuid: string, @Body() dto: AddMemberDto) {
    return this.workspacesService.addMember(uuid, dto);
  }

  @Patch(':uuid/members/:userUuid')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.MembersChangeRole)
  updateMemberRole(
    @Param('uuid') uuid: string,
    @Param('userUuid') userUuid: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspacesService.updateMemberRole(uuid, userUuid, dto);
  }

  @Delete(':uuid/members/:userUuid')
  @HttpCode(204)
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.MembersRemove)
  async removeMember(@Param('uuid') uuid: string, @Param('userUuid') userUuid: string) {
    await this.workspacesService.removeMember(uuid, userUuid);
    return null;
  }

  // ---------- GitHub linking ----------
  @Patch(':uuid/members/:userUuid/github-login')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.MembersChangeRole)
  setMemberGithubLogin(
    @Param('uuid') uuid: string,
    @Param('userUuid') userUuid: string,
    @Body() dto: SetMemberGithubLoginDto,
  ) {
    return this.workspacesService.setMemberGithubLogin(uuid, userUuid, dto.githubLogin);
  }
}
