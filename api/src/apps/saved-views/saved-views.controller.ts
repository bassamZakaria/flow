import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SavedViewsService } from './saved-views.service';
import { CreateSavedViewDto, UpdateSavedViewDto } from './dtos/saved-view.dto';

@ApiTags('saved-views')
@Controller()
export class SavedViewsController {
  constructor(private readonly savedViewsService: SavedViewsService) {}

  @Get('projects/:projectUuid/views')
  list(@Param('projectUuid') projectUuid: string) {
    return this.savedViewsService.listForProject(projectUuid);
  }

  @Post('projects/:projectUuid/views')
  create(@Param('projectUuid') projectUuid: string, @Body() dto: CreateSavedViewDto) {
    return this.savedViewsService.create(projectUuid, dto);
  }

  @Patch('views/:uuid')
  update(@Param('uuid') uuid: string, @Body() dto: UpdateSavedViewDto) {
    return this.savedViewsService.update(uuid, dto);
  }

  @Delete('views/:uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.savedViewsService.remove(uuid);
    return null;
  }
}
