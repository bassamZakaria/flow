import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { DemosService } from './demos.service';
import { CreateDemoSessionDto } from './dtos/request-dtos/create-demo-session.dto';
import { ListDemoSessionsDto } from './dtos/request-dtos/list-demo-sessions.dto';

@ApiTags('demos')
@Controller('demo-sessions')
export class DemosController {
  constructor(private readonly demosService: DemosService) {}

  @Post()
  conclude(@Body() dto: CreateDemoSessionDto) {
    return this.demosService.concludeSession(dto);
  }

  @Get()
  list(@Query() dto: ListDemoSessionsDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.demosService.list(dto, user?.sub);
  }

  @Get(':uuid')
  getOne(@Param('uuid') uuid: string) {
    return this.demosService.getByUuid(uuid);
  }

  @Delete(':uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string) {
    await this.demosService.remove(uuid);
    return null;
  }
}
