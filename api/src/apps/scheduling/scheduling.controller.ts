import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SchedulingService } from './scheduling.service';
import { DateField } from '@/common/decorators/field.decorators';

class RunSchedulingDto {
  @DateField({ optional: true })
  startDate?: Date;
}

@ApiTags('scheduling')
@Controller()
export class SchedulingController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Post('projects/:projectUuid/scheduling/run')
  run(@Param('projectUuid') projectUuid: string, @Body() dto: RunSchedulingDto) {
    return this.schedulingService.runForProject(projectUuid, { startDate: dto.startDate });
  }

  @Get('projects/:projectUuid/scheduling/gantt')
  gantt(@Param('projectUuid') projectUuid: string) {
    return this.schedulingService.ganttDataForProject(projectUuid);
  }
}
