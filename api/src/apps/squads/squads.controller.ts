import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SquadsService } from './squads.service';
import { CreateSquadDto } from './dtos/create-squad.dto';
import { UpdateSquadDto } from './dtos/update-squad.dto';
import { AddSquadMemberDto, UpdateSquadMemberRoleDto } from './dtos/squad-member.dto';

@ApiTags('squads')
@Controller('squads')
export class SquadsController {
  constructor(private readonly squadsService: SquadsService) {}

  @Post()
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
  listForUser(@Param('userUuid') userUuid: string) {
    return this.squadsService.listSquadsForUser(userUuid);
  }

  @Get(':uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.squadsService.findByUuid(uuid);
  }

  @Patch(':uuid')
  update(@Param('uuid') uuid: string, @Body() dto: UpdateSquadDto) {
    return this.squadsService.update(uuid, dto);
  }

  @Delete(':uuid')
  @HttpCode(204)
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
  addMember(@Param('uuid') uuid: string, @Body() dto: AddSquadMemberDto) {
    return this.squadsService.addMember(uuid, dto);
  }

  @Patch(':uuid/members/:userUuid')
  updateMemberRole(
    @Param('uuid') uuid: string,
    @Param('userUuid') userUuid: string,
    @Body() dto: UpdateSquadMemberRoleDto,
  ) {
    return this.squadsService.updateMemberRole(uuid, userUuid, dto);
  }

  @Delete(':uuid/members/:userUuid')
  @HttpCode(204)
  async removeMember(@Param('uuid') uuid: string, @Param('userUuid') userUuid: string) {
    await this.squadsService.removeMember(uuid, userUuid);
    return null;
  }
}
