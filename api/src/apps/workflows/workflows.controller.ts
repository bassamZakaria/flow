import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowsService } from './workflows.service';
import { WorkflowVersionsService } from './workflow-versions.service';
import { CreateWorkflowDto, PatchWorkflowDto } from './dtos/workflow.dto';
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
  ) {}

  @Get('workspaces/:workspaceUuid/workflows')
  @RequirePermission(PermissionKey.WorkflowsView)
  list(
    @Param('workspaceUuid') _workspaceUuid: string,
    @Query() query: ListWorkflowsQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.workflowsService.list(user?.workspaceId ?? 0, {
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
    const workflow = await this.workflowsService.create(user?.workspaceId ?? 0, {
      name: dto.name,
      description: dto.description,
      color: dto.color,
    });
    const draft = await this.versionsService.createDraft(user?.workspaceId ?? 0, workflow.uuid, {
      cloneFromVersionUuid: dto.cloneFromVersionUuid,
    });
    return Object.assign(workflow, { currentVersion: draft });
  }

  @Get('workflows/:uuid')
  @RequirePermission(PermissionKey.WorkflowsView)
  get(
    @Param('uuid') uuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.workflowsService.getByUuid(user?.workspaceId ?? 0, uuid);
  }

  @Patch('workflows/:uuid')
  @RequirePermission(PermissionKey.WorkflowsManage)
  patch(
    @Param('uuid') uuid: string,
    @Body() dto: PatchWorkflowDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.workflowsService.patch(user?.workspaceId ?? 0, uuid, dto);
  }

  @Delete('workflows/:uuid')
  @HttpCode(204)
  @RequirePermission(PermissionKey.WorkflowsManage)
  async remove(
    @Param('uuid') uuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    await this.workflowsService.softDelete(user?.workspaceId ?? 0, uuid);
    return null;
  }
}
