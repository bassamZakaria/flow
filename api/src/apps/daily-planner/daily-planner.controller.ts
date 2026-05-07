import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { DailyPlannerService } from './daily-planner.service';
import {
  AddPlanItemDto,
  CommitPlanDto,
  GetTodayQueryDto,
  ReorderPlanDto,
  UpdatePlanItemDto,
} from './dtos/daily-plan.dto';

@ApiTags('daily-planner')
@Controller('daily-plans')
export class DailyPlannerController {
  constructor(private readonly service: DailyPlannerService) {}

  // GET /api/daily-plans/today?workspaceUuid=...&date=YYYY-MM-DD
  @Get('today')
  today(
    @Query() query: GetTodayQueryDto & { workspaceUuid: string },
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!query.workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.getToday(user!.sub, query.workspaceUuid, query.date);
  }

  // GET /api/daily-plans/today/pr-links?workspaceUuid=...
  @Get('today/pr-links')
  todayPrLinks(
    @Query('workspaceUuid') workspaceUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.getPrLinksForToday(user!.sub, workspaceUuid);
  }

  @Post('items')
  addItem(
    @Query('workspaceUuid') workspaceUuid: string,
    @Body() dto: AddPlanItemDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.addItem(user!.sub, workspaceUuid, dto);
  }

  @Patch('items/:itemUuid')
  updateItem(
    @Param('itemUuid') itemUuid: string,
    @Query('workspaceUuid') workspaceUuid: string,
    @Body() dto: UpdatePlanItemDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.updateItem(user!.sub, workspaceUuid, itemUuid, dto);
  }

  @Delete('items/:itemUuid')
  @HttpCode(200)
  removeItem(
    @Param('itemUuid') itemUuid: string,
    @Query('workspaceUuid') workspaceUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.removeItem(user!.sub, workspaceUuid, itemUuid);
  }

  @Post('reorder')
  reorder(
    @Query('workspaceUuid') workspaceUuid: string,
    @Body() dto: ReorderPlanDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.reorder(user!.sub, workspaceUuid, dto);
  }

  @Post('commit')
  commit(
    @Query('workspaceUuid') workspaceUuid: string,
    @Body() _dto: CommitPlanDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user) ExceptionUtility.forbidden('Not authenticated');
    if (!workspaceUuid) ExceptionUtility.badRequest('workspaceUuid is required');
    return this.service.commit(user!.sub, workspaceUuid);
  }
}
