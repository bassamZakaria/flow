import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MinRole } from '@/apps/auth/workspace-scope.guard';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { AgentsService } from './agents.service';
import { CreateAgentDto } from './dtos/create-agent.dto';

@ApiTags('agents')
@Controller('workspaces/:workspaceUuid/agents')
@MinRole(WorkspaceRole.Admin)
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  private workspaceId(user?: AuthenticatedUser): number {
    if (!user?.workspaceId) ExceptionUtility.badRequest('Workspace context missing');
    return user.workspaceId;
  }

  @Get()
  list(@CurrentUser() user?: AuthenticatedUser) {
    return this.agents.list(this.workspaceId(user));
  }

  @Post()
  create(@Body() dto: CreateAgentDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.agents.create(this.workspaceId(user), dto.name, user?.sub);
  }

  @Post(':agentUuid/keys')
  createKey(@Param('agentUuid') agentUuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.agents.createKey(this.workspaceId(user), agentUuid, user?.sub);
  }

  @Delete(':agentUuid/keys/:keyUuid')
  revokeKey(
    @Param('agentUuid') agentUuid: string,
    @Param('keyUuid') keyUuid: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.agents.revokeKey(this.workspaceId(user), agentUuid, keyUuid, user?.sub);
  }
}
