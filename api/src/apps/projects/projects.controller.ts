import { AgentKeyAllowed } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { ProjectListsService } from './project-lists.service';
import { CreateProjectDto } from './dtos/create-project.dto';
import { UpdateProjectDto } from './dtos/update-project.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { StringField } from '@/common/decorators/field.decorators';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { WorkspaceRole } from '@/common/enums/domain.enums';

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
  @MinRole(WorkspaceRole.Admin)
  create(@Body() dto: CreateProjectDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.projectsService.create({ ...dto, createdByUuid: user?.sub ?? dto.createdByUuid });
  }

  @AgentKeyAllowed()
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

  @Get('workspaces/:workspaceUuid/projects/trash')
  @MinRole(WorkspaceRole.Admin)
  listTrash(@Param('workspaceUuid') workspaceUuid: string) {
    return this.projectsService.listTrash(workspaceUuid);
  }

  @Get('projects/:uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.projectsService.findByUuid(uuid);
  }

  @Patch('projects/:uuid')
  @MinRole(WorkspaceRole.Admin)
  update(@Param('uuid') uuid: string, @Body() dto: UpdateProjectDto) {
    return this.projectsService.update(uuid, dto);
  }

  @Delete('projects/:uuid')
  @HttpCode(204)
  @MinRole(WorkspaceRole.Admin)
  async remove(@Param('uuid') uuid: string) {
    await this.projectsService.remove(uuid);
    return null;
  }

  @Post('projects/:uuid/restore')
  @MinRole(WorkspaceRole.Admin)
  restore(@Param('uuid') uuid: string) {
    return this.projectsService.restore(uuid);
  }

  // ---------- Sub-lists ----------
  @Get('projects/:projectUuid/lists')
  listLists(@Param('projectUuid') projectUuid: string) {
    return this.listsService.listForProject(projectUuid);
  }

  @Post('projects/:projectUuid/lists')
  @MinRole(WorkspaceRole.Member)
  createList(@Param('projectUuid') projectUuid: string, @Body() dto: CreateListDto) {
    return this.listsService.create(projectUuid, dto);
  }

  @Patch('lists/:uuid')
  @MinRole(WorkspaceRole.Member)
  updateList(@Param('uuid') uuid: string, @Body() dto: UpdateListDto) {
    return this.listsService.update(uuid, dto);
  }

  @Delete('lists/:uuid')
  @HttpCode(204)
  @MinRole(WorkspaceRole.Admin)
  async removeList(@Param('uuid') uuid: string) {
    await this.listsService.remove(uuid);
    return null;
  }
}
