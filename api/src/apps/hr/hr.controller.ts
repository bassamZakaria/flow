import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { HrService } from './hr.service';
import {
  CalendarRangeDto,
  CreateVacationRequestDto,
  DecideVacationDto,
  ListVacationRequestsDto,
  UpdateVacationRequestDto,
} from './dtos/vacation.dto';

@ApiTags('hr')
@Controller('hr/vacation-requests')
export class HrController {
  constructor(private readonly hrService: HrService) {}

  @Post()
  create(@Body() dto: CreateVacationRequestDto) {
    return this.hrService.create(dto);
  }

  @Get()
  list(@Query() dto: ListVacationRequestsDto) {
    return this.hrService.list(dto);
  }

  @Get('calendar')
  calendar(@Query() dto: CalendarRangeDto) {
    return this.hrService.calendar(dto);
  }

  @Get('out-today')
  outToday() {
    return this.hrService.outToday();
  }

  @Get('upcoming')
  upcoming(@Query('requesterUuid') requesterUuid: string) {
    return this.hrService.upcomingForUser(requesterUuid);
  }

  @Get(':uuid')
  detail(@Param('uuid') uuid: string) {
    return this.hrService.findByUuid(uuid);
  }

  @Patch(':uuid')
  update(@Param('uuid') uuid: string, @Body() dto: UpdateVacationRequestDto) {
    return this.hrService.update(uuid, dto);
  }

  @Post(':uuid/approve')
  approve(@Param('uuid') uuid: string, @Body() dto: DecideVacationDto) {
    return this.hrService.approve(uuid, dto);
  }

  @Post(':uuid/reject')
  reject(@Param('uuid') uuid: string, @Body() dto: DecideVacationDto) {
    return this.hrService.reject(uuid, dto);
  }

  @Delete(':uuid')
  @HttpCode(200)
  cancel(@Param('uuid') uuid: string) {
    return this.hrService.cancel(uuid);
  }
}
