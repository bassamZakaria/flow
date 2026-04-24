import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { ProjectListsService } from './project-lists.service';
import { CreateProjectDto } from './dtos/create-project.dto';
import { UpdateProjectDto } from './dtos/update-project.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { StringField } from '@/common/decorators/field.decorators';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

class CreateListDto {
  @StringField({ maxLength: 120 })
  name!: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;
}

class UpdateListDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @StringField({ optional: true, maxLength: 500 })
  description?: string;

  @StringField({ optional: true, maxLength: 16 })
  color?: string;
}

@ApiTags('projects')
@Controller()
export class ProjectsController {
  constructor(
    private readonly projectsService: ProjectsService,
    private readonly listsService: ProjectListsService,
  ) {}

  @Post('projects')
  create(@Body() dto: CreateProjectDto) {
    return this.projectsService.create(dto);
  }

  @Get('workspaces/:workspaceUuid/projects')
  findAllForWorkspace(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query() dto: PaginationDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.projectsService.findAllForWorkspace(
      workspaceUuid,
      dto,
      user ? { email: user.email, role: user.workspaceRole } : undefined,
    );
  }

  @Get('projects/:uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.projectsService.findByUuid(uuid);
  }

  @Patch('projects/:uuid')
  update(@Param('uuid') uuid: string, @Body() dto: UpdateProjectDto) {
    return this.projectsService.update(uuid, dto);
  }

  @Delete('projects/:uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.projectsService.remove(uuid);
    return null;
  }

  // ---------- Sub-lists ----------
  @Get('projects/:projectUuid/lists')
  listLists(
    @Param('projectUuid') projectUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.listsService.listForProject(
      projectUuid,
      user ? { email: user.email, role: user.workspaceRole } : undefined,
    );
  }

  @Post('projects/:projectUuid/lists')
  createList(@Param('projectUuid') projectUuid: string, @Body() dto: CreateListDto) {
    return this.listsService.create(projectUuid, dto);
  }

  @Patch('lists/:uuid')
  updateList(@Param('uuid') uuid: string, @Body() dto: UpdateListDto) {
    return this.listsService.update(uuid, dto);
  }

  @Delete('lists/:uuid')
  @HttpCode(204)
  async removeList(@Param('uuid') uuid: string) {
    await this.listsService.remove(uuid);
    return null;
  }
}
