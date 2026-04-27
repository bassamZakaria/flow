import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkflowMigrationService } from './workflow-migration.service';
import { RequirePermission } from '@/apps/auth/require-permission.decorator';
import { PermissionKey } from '@/common/enums/permission.enums';
import { UUIDField } from '@/common/decorators/field.decorators';

class MigrateTaskDto {
  @UUIDField() targetVersionUuid!: string;
}

class MigrationPreviewQuery {
  @UUIDField() targetVersionUuid!: string;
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
  ) {
    return this.migrationService.previewTask(taskUuid, query.targetVersionUuid);
  }

  @Post('tasks/:uuid/migrate-workflow-version')
  @RequirePermission(PermissionKey.WorkflowsManage)
  migrate(
    @Param('uuid') taskUuid: string,
    @Body() dto: MigrateTaskDto,
  ) {
    return this.migrationService.migrateTask(taskUuid, dto.targetVersionUuid);
  }
}
