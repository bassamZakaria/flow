import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowVersionsService } from './workflow-versions.service';
import { WorkflowAssignmentsService } from './workflow-assignments.service';
import { WorkflowValidatorService } from './workflow-validator.service';
import { BulkUpsertVersionDto, AssignWorkflowDto } from './dtos/workflow-version.dto';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';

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
  listVersions(@Param('uuid') uuid: string) {
    return this.versionsService.listVersions(uuid);
  }

  @Post('workflows/:uuid/versions')
  @RequirePermission(PermissionKey.WorkflowsManage)
  createDraft(@Param('uuid') uuid: string) {
    return this.versionsService.createDraft(uuid);
  }

  @Get('workflow-versions/:uuid')
  @RequirePermission(PermissionKey.WorkflowsView)
  getTree(@Param('uuid') uuid: string) {
    return this.versionsService.getTree(uuid);
  }

  @Patch('workflow-versions/:uuid')
  @RequirePermission(PermissionKey.WorkflowsManage)
  bulkUpsert(@Param('uuid') uuid: string, @Body() dto: BulkUpsertVersionDto) {
    return this.versionsService.bulkUpsert(uuid, dto);
  }

  @Post('workflow-versions/:uuid/publish')
  @RequirePermission(PermissionKey.WorkflowsManage)
  publish(@Param('uuid') uuid: string) {
    return this.versionsService.publish(uuid, null);
  }

  @Post('workflow-versions/:uuid/archive')
  @RequirePermission(PermissionKey.WorkflowsManage)
  archive(@Param('uuid') uuid: string) {
    return this.versionsService.archive(uuid);
  }

  @Get('workflow-versions/:uuid/validate')
  @RequirePermission(PermissionKey.WorkflowsView)
  async validate(@Param('uuid') uuid: string) {
    const tree = await this.versionsService.getTree(uuid);
    return this.validator.validate(this.versionsService.toValidationVersion(tree));
  }

  @Post('projects/:uuid/workflow-assignment')
  @RequirePermission(PermissionKey.WorkflowsAssign)
  assign(
    @Param('uuid') projectUuid: string,
    @Body() dto: AssignWorkflowDto,
  ) {
    return this.assignmentsService.assign(projectUuid, dto.workflowUuid, null);
  }
}
