import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowVersionsService } from './workflow-versions.service';
import { WorkflowAssignmentsService } from './workflow-assignments.service';
import { WorkflowValidatorService } from './workflow-validator.service';
import { BulkUpsertVersionDto, AssignWorkflowDto } from './dtos/workflow-version.dto';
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
  ) {}

  @Get('workflows/:uuid/versions')
  @RequirePermission(PermissionKey.WorkflowsView)
  listVersions(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.versionsService.listVersions(user?.workspaceId ?? 0, uuid);
  }

  @Post('workflows/:uuid/versions')
  @RequirePermission(PermissionKey.WorkflowsManage)
  createDraft(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.versionsService.createDraft(user?.workspaceId ?? 0, uuid);
  }

  @Get('workflow-versions/:uuid')
  @RequirePermission(PermissionKey.WorkflowsView)
  getTree(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.versionsService.getTree(user?.workspaceId ?? 0, uuid);
  }

  @Patch('workflow-versions/:uuid')
  @RequirePermission(PermissionKey.WorkflowsManage)
  bulkUpsert(@Param('uuid') uuid: string, @Body() dto: BulkUpsertVersionDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.versionsService.bulkUpsert(user?.workspaceId ?? 0, uuid, dto);
  }

  @Post('workflow-versions/:uuid/publish')
  @RequirePermission(PermissionKey.WorkflowsManage)
  publish(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.versionsService.publish(user?.workspaceId ?? 0, uuid, null);
  }

  @Post('workflow-versions/:uuid/archive')
  @RequirePermission(PermissionKey.WorkflowsManage)
  archive(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.versionsService.archive(user?.workspaceId ?? 0, uuid);
  }

  @Get('workflow-versions/:uuid/validate')
  @RequirePermission(PermissionKey.WorkflowsView)
  async validate(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const tree = await this.versionsService.getTree(user?.workspaceId ?? 0, uuid);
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
