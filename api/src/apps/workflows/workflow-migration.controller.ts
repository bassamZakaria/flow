import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowMigrationService } from './workflow-migration.service';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { UUIDField } from '@/common/decorators/field.decorators';
import { IsArray } from 'class-validator';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

class MigrateTaskDto {
  @UUIDField() targetVersionUuid!: string;
}

class MigrationPreviewQuery {
  @UUIDField() targetVersionUuid!: string;
}

export class MigrateProjectTasksDto {
  @UUIDField() targetVersionUuid!: string;
  @IsArray() @UUIDField({ each: true }) taskUuids!: string[];
}

@ApiTags('workflow-migration')
@Controller()
export class WorkflowMigrationController {
  constructor(private readonly migrationService: WorkflowMigrationService) {}

  @Get('tasks/:uuid/migration-preview')
  @RequirePermission(PermissionKey.WorkflowsView)
  preview(
    @Param('uuid') taskUuid: string,
    @Query() query: MigrationPreviewQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.migrationService.previewTask(user?.workspaceId ?? 0, taskUuid, query.targetVersionUuid);
  }

  @Post('tasks/:uuid/migrate-workflow-version')
  @RequirePermission(PermissionKey.WorkflowsManage)
  migrate(
    @Param('uuid') taskUuid: string,
    @Body() dto: MigrateTaskDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.migrationService.migrateTask(user?.workspaceId ?? 0, taskUuid, dto.targetVersionUuid);
  }

  @Get('projects/:uuid/migration-preview')
  @RequirePermission(PermissionKey.WorkflowsView)
  previewProject(
    @Param('uuid') projectUuid: string,
    @Query() query: MigrationPreviewQuery,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.migrationService.previewProject(user?.workspaceId ?? 0, projectUuid, query.targetVersionUuid);
  }

  @Post('projects/:uuid/migrate-tasks')
  @RequirePermission(PermissionKey.WorkflowsManage)
  migrateProjectTasks(
    @Param('uuid') projectUuid: string,
    @Body() dto: MigrateProjectTasksDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.migrationService.migrateProjectTasks(user?.workspaceId ?? 0, projectUuid, dto.targetVersionUuid, dto.taskUuids);
  }
}
