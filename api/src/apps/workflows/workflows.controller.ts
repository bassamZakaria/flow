import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { WorkflowsService } from './workflows.service';
import { WorkflowVersionsService } from './workflow-versions.service';
import { CreateWorkflowDto, PatchWorkflowDto } from './dtos/workflow.dto';
import { resolveWorkspaceIdOrDevFallback } from './dev-workspace-fallback';
import { WorkflowStatus } from '@/common/enums/workflow.enums';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { BooleanField, EnumField } from '@/common/decorators/field.decorators';

class ListWorkflowsQuery {
  @EnumField(() => WorkflowStatus, { optional: true }) status?: WorkflowStatus;
  @BooleanField({ optional: true }) includeSystem?: boolean;
}

@ApiTags('workflows')
@Controller()
export class WorkflowsController {
  constructor(
    private readonly workflowsService: WorkflowsService,
    private readonly versionsService: WorkflowVersionsService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('workspaces/:workspaceUuid/workflows')
  @RequirePermission(PermissionKey.WorkflowsView)
  async list(
    @Param('workspaceUuid') _workspaceUuid: string,
    @Query() query: ListWorkflowsQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.workflowsService.list(workspaceId, {
      status: query.status,
      includeSystem: query.includeSystem,
    });
  }

  @Post('workspaces/:workspaceUuid/workflows')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async create(
    @Param('workspaceUuid') _workspaceUuid: string,
    @Body() dto: CreateWorkflowDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    const workflow = await this.workflowsService.create(workspaceId, {
      name: dto.name,
      description: dto.description,
      color: dto.color,
    });
    const draft = await this.versionsService.createDraft(workspaceId, workflow.uuid, {
      cloneFromVersionUuid: dto.cloneFromVersionUuid,
    });
    return Object.assign(workflow, { currentVersion: draft });
  }

  @Get('workflows/:uuid')
  @RequirePermission(PermissionKey.WorkflowsView)
  async get(
    @Param('uuid') uuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.workflowsService.getByUuid(workspaceId, uuid);
  }

  @Patch('workflows/:uuid')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async patch(
    @Param('uuid') uuid: string,
    @Body() dto: PatchWorkflowDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.workflowsService.patch(workspaceId, uuid, dto);
  }

  @Delete('workflows/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.WorkflowsManage)
  async remove(
    @Param('uuid') uuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    await this.workflowsService.softDelete(workspaceId, uuid);
    return null;
  }
}
