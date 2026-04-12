import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dtos/create-project.dto';
import { UpdateProjectDto } from './dtos/update-project.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';

@ApiTags('projects')
@Controller()
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Post('projects')
  create(@Body() dto: CreateProjectDto) {
    return this.projectsService.create(dto);
  }

  @Get('workspaces/:workspaceUuid/projects')
  findAllForWorkspace(
    @Param('workspaceUuid') workspaceUuid: string,
    @Query() dto: PaginationDto,
  ) {
    return this.projectsService.findAllForWorkspace(workspaceUuid, dto);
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
}
