import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BoardsService } from './boards.service';
import { CreateBoardDto } from './dtos/create-board.dto';
import { UpdateBoardDto } from './dtos/update-board.dto';
import { CreateColumnDto, ReorderColumnsDto, UpdateColumnDto } from './dtos/column.dto';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { WorkspaceRole } from '@/common/enums/domain.enums';

@ApiTags('boards')
@Controller()
export class BoardsController {
  constructor(private readonly boardsService: BoardsService) {}

  @Post('boards')
  @MinRole(WorkspaceRole.Admin)
  create(@Body() dto: CreateBoardDto) {
    return this.boardsService.create(dto);
  }

  @Get('projects/:projectUuid/boards')
  listForProject(@Param('projectUuid') projectUuid: string) {
    return this.boardsService.listForProject(projectUuid);
  }

  @Get('boards/:uuid')
  findOne(@Param('uuid') uuid: string) {
    return this.boardsService.findByUuid(uuid);
  }

  @Patch('boards/:uuid')
  @MinRole(WorkspaceRole.Admin)
  update(@Param('uuid') uuid: string, @Body() dto: UpdateBoardDto) {
    return this.boardsService.update(uuid, dto);
  }

  @Delete('boards/:uuid')
  @MinRole(WorkspaceRole.Admin)
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.boardsService.remove(uuid);
    return null;
  }

  // ---------- Columns ----------
  @Post('boards/:uuid/columns')
  @MinRole(WorkspaceRole.Admin)
  addColumn(@Param('uuid') uuid: string, @Body() dto: CreateColumnDto) {
    return this.boardsService.addColumn(uuid, dto);
  }

  @Patch('boards/:uuid/columns/:columnUuid')
  @MinRole(WorkspaceRole.Admin)
  updateColumn(
    @Param('uuid') uuid: string,
    @Param('columnUuid') columnUuid: string,
    @Body() dto: UpdateColumnDto,
  ) {
    return this.boardsService.updateColumn(uuid, columnUuid, dto);
  }

  @Post('boards/:uuid/columns/reorder')
  @MinRole(WorkspaceRole.Admin)
  reorderColumns(@Param('uuid') uuid: string, @Body() dto: ReorderColumnsDto) {
    return this.boardsService.reorderColumns(uuid, dto);
  }

  @Delete('boards/:uuid/columns/:columnUuid')
  @MinRole(WorkspaceRole.Admin)
  @HttpCode(204)
  async removeColumn(@Param('uuid') uuid: string, @Param('columnUuid') columnUuid: string) {
    await this.boardsService.removeColumn(uuid, columnUuid);
    return null;
  }
}
