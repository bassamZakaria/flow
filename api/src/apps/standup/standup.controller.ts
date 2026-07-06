import { Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { StandupService } from './standup.service';
import { StringField } from '@/common/decorators/field.decorators';

class GenerateDto {
  @StringField({ optional: true })
  date?: string;
}

@ApiTags('standup')
@Controller()
export class StandupController {
  constructor(private readonly standupService: StandupService) {}

  @Post('workspaces/:workspaceUuid/standup/generate')
  async generate(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query() dto: GenerateDto,
  ) {
    const date = dto.date ?? new Date().toISOString().slice(0, 10);
    const data = await this.standupService.generate(workspaceUuid, date);
    await this.standupService.saveReport(workspaceUuid, date, data);
    return data;
  }

  @Get('workspaces/:workspaceUuid/standup/history')
  history(@Param('workspaceUuid') workspaceUuid: string) {
    return this.standupService.getHistory(workspaceUuid);
  }

  @Get('workspaces/:workspaceUuid/standup/history/batch')
  historyBatch(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query('days') days?: string,
  ) {
    const parsed = days ? Number.parseInt(days, 10) : 14;
    const n = Number.isFinite(parsed) && parsed > 0 ? parsed : 14;
    return this.standupService.getHistoryBatch(workspaceUuid, n);
  }

  @Get('workspaces/:workspaceUuid/standup/reports/:uuid')
  getReport(@Param('workspaceUuid') workspaceUuid: string, @Param('uuid') uuid: string) {
    return this.standupService.getReport(workspaceUuid, uuid);
  }
}
