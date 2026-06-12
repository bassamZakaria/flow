import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { ClickupConflictResolution, WorkspaceRole } from '@/common/enums/domain.enums';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { ClickupSyncService } from './clickup-sync.service';
import { ClickupSyncRunnerService } from './clickup-sync-runner.service';
import { SaveIntegrationDto } from './request-dtos/save-integration.dto';
import { CreateMappingDto } from './request-dtos/create-mapping.dto';
import { UpdateMappingDto } from './request-dtos/update-mapping.dto';
import { ConflictResolutionAction, ResolveConflictDto } from './request-dtos/resolve-conflict.dto';

@ApiTags('clickup-sync')
@Controller('workspaces/:workspaceUuid/clickup-sync')
export class ClickupSyncController {
  constructor(
    private readonly syncService: ClickupSyncService,
    private readonly runner: ClickupSyncRunnerService,
  ) {}

  private workspaceId(user?: AuthenticatedUser): number {
    if (!user?.workspaceId) ExceptionUtility.badRequest('Workspace context missing');
    return user.workspaceId;
  }

  // ---------- Integration ----------

  @Get('integration')
  @MinRole(WorkspaceRole.Owner)
  getIntegration(@CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.getIntegration(this.workspaceId(user));
  }

  @Put('integration')
  @MinRole(WorkspaceRole.Owner)
  saveIntegration(@Body() dto: SaveIntegrationDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.saveIntegration(this.workspaceId(user), dto.apiToken);
  }

  @Delete('integration')
  @MinRole(WorkspaceRole.Owner)
  deleteIntegration(@CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.deleteIntegration(this.workspaceId(user));
  }

  @Get('hierarchy')
  @MinRole(WorkspaceRole.Owner)
  getHierarchy(@CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.getHierarchy(this.workspaceId(user));
  }

  // ---------- Mappings ----------

  @Get('mappings')
  @MinRole(WorkspaceRole.Owner)
  listMappings(@CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.listMappings(this.workspaceId(user));
  }

  @Post('mappings')
  @MinRole(WorkspaceRole.Owner)
  createMapping(@Body() dto: CreateMappingDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.createMapping(this.workspaceId(user), dto);
  }

  @Patch('mappings/:mappingUuid')
  @MinRole(WorkspaceRole.Owner)
  updateMapping(
    @Param('mappingUuid') mappingUuid: string,
    @Body() dto: UpdateMappingDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.syncService.updateMapping(this.workspaceId(user), mappingUuid, dto);
  }

  @Delete('mappings/:mappingUuid')
  @MinRole(WorkspaceRole.Owner)
  deleteMapping(@Param('mappingUuid') mappingUuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.syncService.deleteMapping(this.workspaceId(user), mappingUuid);
  }

  @Get('mappings/:mappingUuid/statuses')
  @MinRole(WorkspaceRole.Owner)
  getMappingStatuses(
    @Param('mappingUuid') mappingUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.syncService.getMappingStatuses(this.workspaceId(user), mappingUuid);
  }

  // ---------- Runs ----------

  @Post('runs')
  @MinRole(WorkspaceRole.Owner)
  triggerSync(@CurrentUser() user?: AuthenticatedUser) {
    return this.runner.triggerSync(this.workspaceId(user));
  }

  @Get('runs')
  @MinRole(WorkspaceRole.Owner)
  listRuns(@CurrentUser() user?: AuthenticatedUser) {
    return this.runner.listRuns(this.workspaceId(user));
  }

  @Get('runs/:runUuid')
  @MinRole(WorkspaceRole.Owner)
  getRun(@Param('runUuid') runUuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.runner.getRun(this.workspaceId(user), runUuid);
  }

  // ---------- Conflicts ----------

  @Get('conflicts')
  @MinRole(WorkspaceRole.Owner)
  listConflicts(
    @Query('status') status?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const resolution =
      status && Object.values(ClickupConflictResolution).includes(status as ClickupConflictResolution)
        ? (status as ClickupConflictResolution)
        : ClickupConflictResolution.Open;
    return this.runner.listConflicts(this.workspaceId(user), resolution);
  }

  @Post('conflicts/:conflictUuid/resolve')
  @MinRole(WorkspaceRole.Owner)
  resolveConflict(
    @Param('conflictUuid') conflictUuid: string,
    @Body() dto: ResolveConflictDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.runner.resolveConflict(
      this.workspaceId(user),
      conflictUuid,
      dto.resolution === ConflictResolutionAction.TakeClickup ? 'TAKE_CLICKUP' : 'KEEP_FLOW',
      user?.sub,
    );
  }
}
