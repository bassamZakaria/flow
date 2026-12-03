import { UserScoped } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

import { AuthenticatedUser, CurrentUser } from '@/apps/auth/current-user.decorator';
import { ReportsService } from './reports.service';
import { RunReportDto } from './dtos/run-report.dto';
import { CreateSavedReportDto, UpdateSavedReportDto } from './dtos/saved-report.dto';

@ApiTags('reports')
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @UserScoped()
  @Get('reports/definitions')
  listDefinitions() {
    return this.reportsService.listDefinitions().map((def) => ({
      key: def.key,
      name: def.name,
      description: def.description,
      category: def.category,
      defaultView: def.defaultView,
      paramsSchema: def.paramsSchema,
      defaultParams: def.defaultParams,
    }));
  }

  @Post('workspaces/:workspaceUuid/reports/run')
  run(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: RunReportDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.reportsService.run(workspaceUuid, dto.key, dto.params, user?.sub);
  }

  @Get('workspaces/:workspaceUuid/reports/saved')
  listSaved(
    @Param('workspaceUuid') workspaceUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.reportsService.listSaved(workspaceUuid, user?.sub);
  }

  @Post('workspaces/:workspaceUuid/reports/saved')
  createSaved(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: CreateSavedReportDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.reportsService.createSaved(workspaceUuid, dto, user?.sub);
  }

  @Get('reports/saved/:uuid')
  getSaved(@Param('uuid') uuid: string) {
    return this.reportsService.findSavedByUuid(uuid);
  }

  @Patch('reports/saved/:uuid')
  updateSaved(@Param('uuid') uuid: string, @Body() dto: UpdateSavedReportDto) {
    return this.reportsService.updateSaved(uuid, dto);
  }

  @Delete('reports/saved/:uuid')
  @HttpCode(204)
  async deleteSaved(@Param('uuid') uuid: string) {
    await this.reportsService.deleteSaved(uuid);
    return null;
  }

  @Post('reports/saved/:uuid/run')
  runSaved(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.reportsService.runSaved(uuid, user?.sub);
  }
}
