import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { StandupService } from './standup.service';
import { StringField, UUIDField } from '@/common/decorators/field.decorators';

class GenerateDto {
  @StringField({ optional: true })
  date?: string;
}

class SaveManualEntryDto {
  @UUIDField()
  userUuid!: string;

  @StringField()
  reportDate!: string;

  @StringField({ optional: true })
  yesterday?: string;

  @StringField({ optional: true })
  today?: string;

  @StringField({ optional: true })
  blockers?: string;
}

@ApiTags('standup')
@Controller()
export class StandupController {
  constructor(private readonly standupService: StandupService) {}

  /** Generate standup report for a workspace on a given date. */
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

  /** Get standup report history for a workspace. */
  @Get('workspaces/:workspaceUuid/standup/history')
  history(@Param('workspaceUuid') workspaceUuid: string) {
    return this.standupService.getHistory(workspaceUuid);
  }

  /** Get a specific saved report by UUID. */
  @Get('standup/reports/:uuid')
  getReport(@Param('uuid') uuid: string) {
    return this.standupService.getReport(uuid);
  }

  /** Persist a user's manual Yesterday/Today/Blockers notes. */
  @Post('workspaces/:workspaceUuid/standup/manual')
  saveManual(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: SaveManualEntryDto,
  ) {
    return this.standupService.saveManualEntry(workspaceUuid, dto.userUuid, dto.reportDate, {
      yesterday: dto.yesterday ?? '',
      today: dto.today ?? '',
      blockers: dto.blockers ?? '',
    });
  }
}
