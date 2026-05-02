import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TimeTrackingService } from './time-tracking.service';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import {
  CreateManualEntryDto,
  EstimatesVsActualsDto,
  ListTimeEntriesDto,
  ReportSummaryDto,
  RunningTimerQueryDto,
  StartTimerDto,
  TimesheetWeeklyDto,
  UpdateTimeEntryDto,
} from './dtos/time-entry.dto';

@ApiTags('time-tracking')
@Controller('time-entries')
export class TimeTrackingController {
  constructor(private readonly timeTrackingService: TimeTrackingService) {}

  @Post('start')
  start(@Body() dto: StartTimerDto) {
    return this.timeTrackingService.startTimer(dto);
  }

  @Post(':uuid/stop')
  stop(@Param('uuid') uuid: string) {
    return this.timeTrackingService.stopTimer(uuid);
  }

  @Post()
  createManual(@Body() dto: CreateManualEntryDto) {
    return this.timeTrackingService.createManual(dto);
  }

  @Patch(':uuid')
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateTimeEntryDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.timeTrackingService.update(uuid, dto, user?.sub);
  }

  @Delete(':uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    await this.timeTrackingService.remove(uuid, user?.sub);
    return null;
  }

  @Get()
  list(@Query() dto: ListTimeEntriesDto) {
    return this.timeTrackingService.list(dto);
  }

  @Get('running')
  running(@Query() dto: RunningTimerQueryDto) {
    return this.timeTrackingService.findRunningForUser(dto.userUuid);
  }

  @Get('reports/summary')
  reportSummary(@Query() dto: ReportSummaryDto) {
    return this.timeTrackingService.reportSummary(dto);
  }

  @Get('reports/estimates-vs-actuals')
  estimatesVsActuals(@Query() dto: EstimatesVsActualsDto) {
    return this.timeTrackingService.estimatesVsActuals(dto);
  }

  @Get('reports/timesheet-weekly')
  timesheetWeekly(@Query() dto: TimesheetWeeklyDto) {
    return this.timeTrackingService.timesheetWeekly(dto);
  }
}
