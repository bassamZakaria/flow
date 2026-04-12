import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { WorkspacesService } from './workspaces.service';
import { CreateWorkspaceDto } from './dtos/create-workspace.dto';
import { UpdateWorkspaceDto } from './dtos/update-workspace.dto';
import { AddMemberDto, UpdateMemberRoleDto } from './dtos/add-member.dto';
import { PaginationDto } from '@/common/dtos/pagination.dto';

@ApiTags('workspaces')
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Post()
  create(@Body() dto: CreateWorkspaceDto) {
    return this.workspacesService.create(dto);
  }

  @Get()
  findAll(@Query() dto: PaginationDto) {
    return this.workspacesService.findAll(dto);
  }

  @Get(':uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.workspacesService.findByUuid(uuid);
  }

  @Patch(':uuid')
  update(@Param('uuid') uuid: string, @Body() dto: UpdateWorkspaceDto) {
    return this.workspacesService.update(uuid, dto);
  }

  @Delete(':uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.workspacesService.remove(uuid);
    return null;
  }

  // ---------- Members ----------
  @Get(':uuid/members')
  listMembers(@Param('uuid') uuid: string) {
    return this.workspacesService.listMembers(uuid);
  }

  @Post(':uuid/members')
  addMember(@Param('uuid') uuid: string, @Body() dto: AddMemberDto) {
    return this.workspacesService.addMember(uuid, dto);
  }

  @Patch(':uuid/members/:userUuid')
  updateMemberRole(
    @Param('uuid') uuid: string,
    @Param('userUuid') userUuid: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspacesService.updateMemberRole(uuid, userUuid, dto);
  }

  @Delete(':uuid/members/:userUuid')
  @HttpCode(204)
  async removeMember(@Param('uuid') uuid: string, @Param('userUuid') userUuid: string) {
    await this.workspacesService.removeMember(uuid, userUuid);
    return null;
  }
}
