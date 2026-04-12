import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PhasesService } from './phases.service';
import {
  TransitionPhaseDto,
  UpdatePhaseStepDto,
  UpdateReviewRoundDto,
} from './dtos/phase.dto';

@ApiTags('phases')
@Controller()
export class PhasesController {
  constructor(private readonly phasesService: PhasesService) {}

  @Get('tasks/:taskUuid/phases')
  listForTask(@Param('taskUuid') taskUuid: string) {
    return this.phasesService.listForTask(taskUuid);
  }

  @Post('phases/:uuid/transition')
  transition(@Param('uuid') uuid: string, @Body() dto: TransitionPhaseDto) {
    return this.phasesService.transition(uuid, dto);
  }

  @Patch('steps/:uuid')
  updateStep(@Param('uuid') uuid: string, @Body() dto: UpdatePhaseStepDto) {
    return this.phasesService.updateStep(uuid, dto);
  }

  @Get('phases/:uuid/review-rounds')
  listReviewRounds(@Param('uuid') uuid: string) {
    return this.phasesService.listReviewRounds(uuid);
  }

  @Patch('review-rounds/:uuid')
  updateReviewRound(@Param('uuid') uuid: string, @Body() dto: UpdateReviewRoundDto) {
    return this.phasesService.updateReviewRound(uuid, dto);
  }
}
