import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { WorkflowVersionsService } from './workflow-versions.service';
import { WorkflowAssignmentsService } from './workflow-assignments.service';
import { WorkflowValidatorService } from './workflow-validator.service';
import { BulkUpsertVersionDto, AssignWorkflowDto } from './dtos/workflow-version.dto';
import { resolveWorkspaceIdOrDevFallback } from './dev-workspace-fallback';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

@ApiTags('workflow-versions')
@Controller()
export class WorkflowVersionsController {
  constructor(
    private readonly versionsService: WorkflowVersionsService,
    private readonly assignmentsService: WorkflowAssignmentsService,
    private readonly validator: WorkflowValidatorService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('workflows/:uuid/versions')
  @RequirePermission(PermissionKey.WorkflowsView)
  async listVersions(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.versionsService.listVersions(workspaceId, uuid);
  }

  @Post('workflows/:uuid/versions')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async createDraft(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.versionsService.createDraft(workspaceId, uuid);
  }

  @Get('workflow-versions/:uuid')
  @RequirePermission(PermissionKey.WorkflowsView)
  async getTree(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.versionsService.getTree(workspaceId, uuid);
  }

  @Patch('workflow-versions/:uuid')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async bulkUpsert(@Param('uuid') uuid: string, @Body() dto: BulkUpsertVersionDto, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.versionsService.bulkUpsert(workspaceId, uuid, dto);
  }

  @Post('workflow-versions/:uuid/publish')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async publish(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.versionsService.publish(workspaceId, uuid, null);
  }

  @Post('workflow-versions/:uuid/archive')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async archive(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.versionsService.archive(workspaceId, uuid);
  }

  @Get('workflow-versions/:uuid/validate')
  @RequirePermission(PermissionKey.WorkflowsView)
  async validate(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    const tree = await this.versionsService.getTree(workspaceId, uuid);
    return this.validator.validate(this.versionsService.toValidationVersion(tree));
  }

  @Get('projects/:uuid/workflow-assignment')
  @RequirePermission(PermissionKey.WorkflowsAssign)
  getAssignment(@Param('uuid') projectUuid: string) {
    return this.assignmentsService.getForProject(projectUuid);
  }

  @Post('projects/:uuid/workflow-assignment')
  @RequirePermission(PermissionKey.WorkflowsAssign)
  assign(
    @Param('uuid') projectUuid: string,
    @Body() dto: AssignWorkflowDto,
  ) {
    return this.assignmentsService.assign(projectUuid, dto.workflowUuid, null);
  }

  @Delete('projects/:uuid/workflow-assignment')
  @RequirePermission(PermissionKey.WorkflowsAssign)
  @HttpCode(HttpStatus.NO_CONTENT)
  unassign(@Param('uuid') projectUuid: string) {
    return this.assignmentsService.unassign(projectUuid);
  }
}
