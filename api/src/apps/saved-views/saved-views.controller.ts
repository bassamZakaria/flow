import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SavedViewsService } from './saved-views.service';
import {
  CreateSavedViewDto,
  ReorderSavedViewsDto,
  UpdateSavedViewDto,
} from './dtos/saved-view.dto';
import { AuthenticatedUser, CurrentUser } from '@/apps/auth/current-user.decorator';

@ApiTags('saved-views')
@Controller()
export class SavedViewsController {
  constructor(private readonly savedViewsService: SavedViewsService) {}

  @Get('projects/:projectUuid/views')
  list(@Param('projectUuid') projectUuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.savedViewsService.listVisibleForProject(projectUuid, user?.sub);
  }

  @Get('workspaces/:workspaceUuid/views')
  listWorkspace(@Param('workspaceUuid') workspaceUuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.savedViewsService.listVisibleForWorkspace(workspaceUuid, user?.sub);
  }

  @Post('workspaces/:workspaceUuid/views')
  createForWorkspace(
    @Param('workspaceUuid') workspaceUuid: string,
    @Body() dto: CreateSavedViewDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.savedViewsService.createForWorkspace(workspaceUuid, dto, user?.sub);
  }

  @Get('views/:uuid')
  get(@Param('uuid') uuid: string) {
    return this.savedViewsService.findByUuid(uuid);
  }

  @Post('projects/:projectUuid/views')
  create(
    @Param('projectUuid') projectUuid: string,
    @Body() dto: CreateSavedViewDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.savedViewsService.create(projectUuid, dto, user?.sub);
  }

  @Patch('views/:uuid')
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateSavedViewDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.savedViewsService.update(uuid, dto, user?.sub, user?.workspaceRole);
  }

  @Post('views/:uuid/duplicate')
  duplicate(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.savedViewsService.duplicate(uuid, user?.sub);
  }

  @Post('projects/:projectUuid/views/reorder')
  @HttpCode(204)
  async reorder(@Param('projectUuid') projectUuid: string, @Body() dto: ReorderSavedViewsDto) {
    await this.savedViewsService.reorder(projectUuid, dto);
    return null;
  }

  @Delete('views/:uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    await this.savedViewsService.remove(uuid, user?.sub, user?.workspaceRole);
    return null;
  }
}
