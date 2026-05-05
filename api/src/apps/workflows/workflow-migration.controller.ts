import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { WorkflowMigrationService } from './workflow-migration.service';
import { resolveWorkspaceIdOrFail } from './dev-workspace-fallback';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { ObjectField, UUIDField } from '@/common/decorators/field.decorators';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

class MigrateTaskDto {
  @UUIDField() targetVersionUuid!: string;
  @ObjectField({ optional: true }) stepMapping?: Record<string, string>;
}

class MigrationPreviewQuery {
  @UUIDField() targetVersionUuid!: string;
}

export class MigrateProjectTasksDto {
  @UUIDField() targetVersionUuid!: string;
  @UUIDField({ each: true }) taskUuids!: string[];
  @ObjectField({ optional: true }) stepMapping?: Record<string, string>;
}

export class MigrateWorkflowTasksDto {
  @UUIDField() targetVersionUuid!: string;
  @ObjectField({ optional: true }) stepMapping?: Record<string, string>;
  @UUIDField({ optional: true, each: true }) onlyProjectUuids?: string[];
}

@ApiTags('workflow-migration')
@Controller()
export class WorkflowMigrationController {
  constructor(
    private readonly migrationService: WorkflowMigrationService,
    @InjectDataSource() private readonly ds: DataSource,
  ) {}

  @Get('tasks/:uuid/migration-preview')
  @RequirePermission(PermissionKey.WorkflowsView)
  async preview(
    @Param('uuid') taskUuid: string,
    @Query() query: MigrationPreviewQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrFail(this.ds, user);
    return this.migrationService.previewTask(workspaceId, taskUuid, query.targetVersionUuid);
  }

  @Post('tasks/:uuid/migrate-workflow-version')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async migrate(
    @Param('uuid') taskUuid: string,
    @Body() dto: MigrateTaskDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrFail(this.ds, user);
    return this.migrationService.migrateTask(
      workspaceId, taskUuid, dto.targetVersionUuid, dto.stepMapping,
    );
  }

  @Get('projects/:uuid/migration-preview')
  @RequirePermission(PermissionKey.WorkflowsView)
  async previewProject(
    @Param('uuid') projectUuid: string,
    @Query() query: MigrationPreviewQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrFail(this.ds, user);
    return this.migrationService.previewProject(workspaceId, projectUuid, query.targetVersionUuid);
  }

  @Post('projects/:uuid/migrate-tasks')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async migrateProjectTasks(
    @Param('uuid') projectUuid: string,
    @Body() dto: MigrateProjectTasksDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrFail(this.ds, user);
    return this.migrationService.migrateProjectTasks(
      workspaceId, projectUuid, dto.targetVersionUuid, dto.taskUuids, dto.stepMapping,
    );
  }

  @Get('workflows/:uuid/migration-impact')
  @RequirePermission(PermissionKey.WorkflowsView)
  async previewWorkflow(
    @Param('uuid') workflowUuid: string,
    @Query() query: MigrationPreviewQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrFail(this.ds, user);
    return this.migrationService.previewWorkflow(workspaceId, workflowUuid, query.targetVersionUuid);
  }

  @Post('workflows/:uuid/migrate-tasks')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async migrateWorkflowTasks(
    @Param('uuid') workflowUuid: string,
    @Body() dto: MigrateWorkflowTasksDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrFail(this.ds, user);
    return this.migrationService.migrateWorkflowTasks(
      workspaceId,
      workflowUuid,
      dto.targetVersionUuid,
      dto.stepMapping,
      dto.onlyProjectUuids,
    );
  }
}
