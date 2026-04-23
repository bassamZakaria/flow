import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { ListNotificationsDto } from './dtos/list-notifications.dto';
import { AuthenticatedUser, CurrentUser } from '@/apps/auth/current-user.decorator';
import { UsersService } from '@/apps/users/users.service';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@ApiTags('notifications')
@Controller('notifications')
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    private readonly users: UsersService,
  ) {}

  private async resolveUserUuid(user: AuthenticatedUser | undefined): Promise<string> {
    if (user?.sub) return user.sub;
    // Dev-mode fallback when FEATURE_AUTH_ENABLED=false: pick the first user so
    // the UI can render a coherent inbox. Matches how other modules degrade.
    const res = await this.users.findAll({ page: 1, pageSize: 1, skip: 0, take: 1 });
    const first = res.items[0];
    if (!first) ExceptionUtility.badRequest('No user context available');
    return first!.uuid;
  }

  @Get()
  async list(@Query() dto: ListNotificationsDto, @CurrentUser() user?: AuthenticatedUser) {
    const uuid = await this.resolveUserUuid(user);
    return this.notifications.listForUser(uuid, dto);
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user?: AuthenticatedUser) {
    const uuid = await this.resolveUserUuid(user);
    return { count: await this.notifications.unreadCount(uuid) };
  }

  @Post(':uuid/read')
  async markRead(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const userUuid = await this.resolveUserUuid(user);
    return this.notifications.markRead(uuid, userUuid);
  }

  @Post('read-all')
  @HttpCode(200)
  async markAllRead(@CurrentUser() user?: AuthenticatedUser, @Body() _body?: unknown) {
    const uuid = await this.resolveUserUuid(user);
    const updated = await this.notifications.markAllRead(uuid);
    return { updated };
  }
}
