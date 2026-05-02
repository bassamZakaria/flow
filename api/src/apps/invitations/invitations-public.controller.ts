import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { SkipWorkspaceScope } from '@/apps/auth/workspace-scope.guard';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { InvitationsService } from './invitations.service';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';

@ApiTags('invitations')
@Controller('invitations')
@SkipWorkspaceScope()
export class InvitationsPublicController {
  constructor(
    private readonly service: InvitationsService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @Post('accept')
  async accept(
    @Body() dto: AcceptInvitationDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    if (!user?.sub) ExceptionUtility.badRequest('Authentication required to accept an invitation');
    const rows = (await this.dataSource.query(
      'SELECT id FROM "user" WHERE uuid = $1 LIMIT 1',
      [user.sub],
    )) as Array<{ id: number }>;
    const userId = rows[0]?.id;
    if (!userId) ExceptionUtility.notFound('User');
    return this.service.acceptByToken(dto.token, userId);
  }
}
