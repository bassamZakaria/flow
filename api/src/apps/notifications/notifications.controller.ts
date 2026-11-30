import { UserScoped } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { ListNotificationsDto } from './dtos/list-notifications.dto';
import { AuthenticatedUser, CurrentUser } from '@/apps/auth/current-user.decorator';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@ApiTags('notifications')
@UserScoped()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  private requireUserUuid(user: AuthenticatedUser | undefined): string {
    if (!user?.sub) ExceptionUtility.unauthorized();
    return user!.sub;
  }

  @Get()
  async list(@Query() dto: ListNotificationsDto, @CurrentUser() user?: AuthenticatedUser) {
    return this.notifications.listForUser(this.requireUserUuid(user), dto);
  }

  @Get('unread-count')
  async unreadCount(@CurrentUser() user?: AuthenticatedUser) {
    return { count: await this.notifications.unreadCount(this.requireUserUuid(user)) };
  }

  @Post(':uuid/read')
  async markRead(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    return this.notifications.markRead(uuid, this.requireUserUuid(user));
  }

  @Post('read-all')
  @HttpCode(200)
  async markAllRead(@CurrentUser() user?: AuthenticatedUser, @Body() _body?: unknown) {
    const updated = await this.notifications.markAllRead(this.requireUserUuid(user));
    return { updated };
  }
}
