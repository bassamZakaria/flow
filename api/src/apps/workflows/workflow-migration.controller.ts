import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { IsObject, IsOptional } from 'class-validator';
import { WorkflowMigrationService } from './workflow-migration.service';
import { resolveWorkspaceIdOrDevFallback } from './dev-workspace-fallback';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { UUIDField } from '@/common/decorators/field.decorators';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

class MigrateTaskDto {
  @UUIDField() targetVersionUuid!: string;
  @IsOptional() @IsObject() stepMapping?: Record<string, string>;
}

class MigrationPreviewQuery {
  @UUIDField() targetVersionUuid!: string;
}

export class MigrateProjectTasksDto {
  @UUIDField() targetVersionUuid!: string;
  @UUIDField({ each: true }) taskUuids!: string[];
  @IsOptional() @IsObject() stepMapping?: Record<string, string>;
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
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.migrationService.previewTask(workspaceId, taskUuid, query.targetVersionUuid);
  }

  @Post('tasks/:uuid/migrate-workflow-version')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async migrate(
    @Param('uuid') taskUuid: string,
    @Body() dto: MigrateTaskDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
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
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.migrationService.previewProject(workspaceId, projectUuid, query.targetVersionUuid);
  }

  @Post('projects/:uuid/migrate-tasks')
  @RequirePermission(PermissionKey.WorkflowsManage)
  async migrateProjectTasks(
    @Param('uuid') projectUuid: string,
    @Body() dto: MigrateProjectTasksDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const workspaceId = await resolveWorkspaceIdOrDevFallback(this.ds, user);
    return this.migrationService.migrateProjectTasks(
      workspaceId, projectUuid, dto.targetVersionUuid, dto.taskUuids, dto.stepMapping,
    );
  }
}
