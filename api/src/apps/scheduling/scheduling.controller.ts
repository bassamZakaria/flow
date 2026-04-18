import { Controller, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SchedulingService } from './scheduling.service';

@ApiTags('scheduling')
@Controller()
export class SchedulingController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Post('projects/:projectUuid/scheduling/run')
  run(@Param('projectUuid') projectUuid: string) {
    return this.schedulingService.schedule(projectUuid);
  }

  @Get('projects/:projectUuid/scheduling/gantt')
  gantt(@Param('projectUuid') _projectUuid: string) {
    return { items: [] };
  }
}
