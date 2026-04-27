import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InvitationsService } from './invitations.service';
import { CreateInvitationsDto } from './dto/create-invitations.dto';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { InvitationStatus, InvitationMode } from './invitation-status.enum';

@ApiTags('invitations')
@Controller('workspaces/:workspaceUuid/invitations')
export class InvitationsController {
  constructor(
    private readonly service: InvitationsService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  @Post()
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.MembersInvite)
  async create(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: CreateInvitationsDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const userId = await this.resolveUserId(user);
    return {
      results: await this.service.create(
        workspaceUuid,
        userId,
        dto.emails,
        dto.role ?? WorkspaceRole.Viewer,
        dto.mode ?? InvitationMode.EmailLink,
      ),
    };
  }

  @Get()
  @MinRole(WorkspaceRole.Admin)
  async list(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query('status') status?: InvitationStatus,
  ) {
    return { invitations: await this.service.listPending(workspaceUuid, status) };
  }

  @Delete(':invitationUuid')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.MembersRemove)
  async revoke(
    @Param('workspaceUuid') workspaceUuid: string,
    @Param('invitationUuid') invitationUuid: string,
  ) {
    await this.service.revoke(workspaceUuid, invitationUuid);
    return { ok: true };
  }

  @Post(':invitationUuid/resend')
  @MinRole(WorkspaceRole.Admin)
  @RequirePermission(PermissionKey.MembersInvite)
  async resend(
    @Param('workspaceUuid') workspaceUuid: string,
    @Param('invitationUuid') invitationUuid: string,
  ) {
    await this.service.resend(workspaceUuid, invitationUuid);
    return { ok: true };
  }

  private async resolveUserId(user?: AuthenticatedUser): Promise<number> {
    if (!user?.sub) return 0;
    const rows = (await this.dataSource.query(
      'SELECT id FROM "user" WHERE uuid = $1 LIMIT 1',
      [user.sub],
    )) as Array<{ id: number }>;
    return rows[0]?.id ?? 0;
  }
}
