import { UserScoped } from '@/apps/auth/workspace-scope.guard';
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
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { SystemAdmin } from '@/apps/auth/system-admin.guard';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@ApiTags('hr')
@UserScoped()
@Controller('hr/vacation-requests')
export class HrController {
  constructor(private readonly hrService: HrService) {}

  @Post()
  create(@Body() dto: CreateVacationRequestDto, @CurrentUser() me?: AuthenticatedUser) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    if (dto.requesterUuid !== me!.sub) {
      ExceptionUtility.forbidden('You may only create vacation requests for yourself');
    }
    return this.hrService.create(dto);
  }

  @Get()
  list(@Query() dto: ListVacationRequestsDto, @CurrentUser() me?: AuthenticatedUser) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    if (!dto.requesterUuid) (dto as ListVacationRequestsDto).requesterUuid = me!.sub;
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
  upcoming(@Query('requesterUuid') requesterUuid: string, @CurrentUser() me?: AuthenticatedUser) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    return this.hrService.upcomingForUser(requesterUuid || me!.sub);
  }

  @Get(':uuid')
  async detail(@Param('uuid') uuid: string, @CurrentUser() me?: AuthenticatedUser) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    return this.hrService.findByUuid(uuid);
  }

  @Patch(':uuid')
  async update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateVacationRequestDto,
    @CurrentUser() me?: AuthenticatedUser,
  ) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    await this.hrService.assertOwnedBy(uuid, me!.sub);
    return this.hrService.update(uuid, dto);
  }

  @Post(':uuid/approve')
  @SystemAdmin()
  approve(
    @Param('uuid') uuid: string,
    @Body() dto: DecideVacationDto,
    @CurrentUser() me?: AuthenticatedUser,
  ) {
    // Decider is the authenticated approver, never a client-supplied deciderUuid.
    return this.hrService.approve(uuid, { ...dto, deciderUuid: me?.sub ?? dto.deciderUuid });
  }

  @Post(':uuid/reject')
  @SystemAdmin()
  reject(
    @Param('uuid') uuid: string,
    @Body() dto: DecideVacationDto,
    @CurrentUser() me?: AuthenticatedUser,
  ) {
    return this.hrService.reject(uuid, { ...dto, deciderUuid: me?.sub ?? dto.deciderUuid });
  }

  @Delete(':uuid')
  @HttpCode(200)
  async cancel(@Param('uuid') uuid: string, @CurrentUser() me?: AuthenticatedUser) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    await this.hrService.assertOwnedBy(uuid, me!.sub);
    return this.hrService.cancel(uuid);
  }
}
