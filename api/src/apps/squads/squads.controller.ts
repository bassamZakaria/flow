import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SquadsService } from './squads.service';
import { CreateSquadDto } from './dtos/create-squad.dto';
import { UpdateSquadDto } from './dtos/update-squad.dto';
import { AddSquadMemberDto, UpdateSquadMemberRoleDto } from './dtos/squad-member.dto';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { WorkspaceRole } from '@/common/enums/domain.enums';

@ApiTags('squads')
@Controller('squads')
export class SquadsController {
  constructor(private readonly squadsService: SquadsService) {}

  @Post()
  @MinRole(WorkspaceRole.Admin)
  create(@Body() dto: CreateSquadDto) {
    return this.squadsService.create(dto);
  }

  @Get()
  findAll(@Query('workspaceUuid') workspaceUuid: string) {
    return this.squadsService.findAllForWorkspace(workspaceUuid);
  }

  @Get('tree')
  findTree(@Query('workspaceUuid') workspaceUuid: string) {
    return this.squadsService.findTreeForWorkspace(workspaceUuid);
  }

  @Get('for-user/:userUuid')
  listForUser(
    @Param('userUuid') userUuid: string,
    @Query('workspaceUuid') _workspaceUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.squadsService.listSquadsForUser(userUuid, user?.workspaceId);
  }

  @Get(':uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.squadsService.findByUuid(uuid);
  }

  @Patch(':uuid')
  @MinRole(WorkspaceRole.Admin)
  update(@Param('uuid') uuid: string, @Body() dto: UpdateSquadDto) {
    return this.squadsService.update(uuid, dto);
  }

  @Delete(':uuid')
  @HttpCode(204)
  @MinRole(WorkspaceRole.Admin)
  async remove(@Param('uuid') uuid: string) {
    await this.squadsService.remove(uuid);
    return null;
  }

  // ---------- Members ----------

  @Get(':uuid/members')
  listMembers(@Param('uuid') uuid: string) {
    return this.squadsService.listMembers(uuid);
  }

  @Post(':uuid/members')
  @MinRole(WorkspaceRole.Admin)
  addMember(@Param('uuid') uuid: string, @Body() dto: AddSquadMemberDto) {
    return this.squadsService.addMember(uuid, dto);
  }

  @Patch(':uuid/members/:userUuid')
  @MinRole(WorkspaceRole.Admin)
  updateMemberRole(
    @Param('uuid') uuid: string,
    @Param('userUuid') userUuid: string,
    @Body() dto: UpdateSquadMemberRoleDto,
  ) {
    return this.squadsService.updateMemberRole(uuid, userUuid, dto);
  }

  @Delete(':uuid/members/:userUuid')
  @HttpCode(204)
  @MinRole(WorkspaceRole.Admin)
  async removeMember(@Param('uuid') uuid: string, @Param('userUuid') userUuid: string) {
    await this.squadsService.removeMember(uuid, userUuid);
    return null;
  }
}
