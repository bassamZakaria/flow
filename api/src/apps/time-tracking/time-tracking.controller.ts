import { UserScoped } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { TimeTrackingService } from './time-tracking.service';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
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
  start(@Body() dto: StartTimerDto, @CurrentUser() user?: AuthenticatedUser) {
    // Timer belongs to the authenticated caller, never a client-supplied userUuid
    // (would let a member log time as someone else).
    return this.timeTrackingService.startTimer({ ...dto, userUuid: user?.sub ?? dto.userUuid });
  }

  @Post(':uuid/stop')
  stop(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.timeTrackingService.stopTimer(uuid, user?.sub);
  }

  @Post()
  createManual(@Body() dto: CreateManualEntryDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.timeTrackingService.createManual({ ...dto, userUuid: user?.sub ?? dto.userUuid });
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
  list(@Query() dto: ListTimeEntriesDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.timeTrackingService.list(dto, user);
  }

  @UserScoped()
  @Get('running')
  running(@Query() dto: RunningTimerQueryDto, @CurrentUser() user?: AuthenticatedUser) {
    if (!user?.sub || (dto.userUuid && dto.userUuid !== user.sub)) {
      ExceptionUtility.forbidden('You may only read your own running timer');
    }
    return this.timeTrackingService.findRunningForUser(user!.sub);
  }

  @Get('reports/summary')
  reportSummary(@Query() dto: ReportSummaryDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.timeTrackingService.reportSummary(dto, user);
  }

  @Get('reports/estimates-vs-actuals')
  estimatesVsActuals(@Query() dto: EstimatesVsActualsDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.timeTrackingService.estimatesVsActuals(dto, user);
  }

  @Get('reports/timesheet-weekly')
  timesheetWeekly(@Query() dto: TimesheetWeeklyDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.timeTrackingService.timesheetWeekly(dto, user);
  }
}
