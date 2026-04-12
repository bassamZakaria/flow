import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { LabelsService } from './labels.service';
import { CreateLabelDto, UpdateLabelDto } from './dtos/label.dto';

@ApiTags('labels')
@Controller()
export class LabelsController {
  constructor(private readonly labelsService: LabelsService) {}

  @Post('workspaces/:workspaceUuid/labels')
  create(@Param('workspaceUuid') workspaceUuid: string, @Body() dto: CreateLabelDto) {
    return this.labelsService.create(workspaceUuid, dto);
  }

  @Get('workspaces/:workspaceUuid/labels')
  list(@Param('workspaceUuid') workspaceUuid: string) {
    return this.labelsService.listForWorkspace(workspaceUuid);
  }

  @Patch('labels/:uuid')
  update(@Param('uuid') uuid: string, @Body() dto: UpdateLabelDto) {
    return this.labelsService.update(uuid, dto);
  }

  @Delete('labels/:uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.labelsService.remove(uuid);
    return null;
  }
}
