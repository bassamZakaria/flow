import { UserScoped } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RemindersService } from './reminders.service';
import { CreateReminderDto, ListRemindersDto } from './dtos/reminder.dto';
import { AuthenticatedUser, CurrentUser } from '@/apps/auth/current-user.decorator';
import { UsersService } from '@/apps/users/users.service';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@ApiTags('reminders')
@Controller()
export class RemindersController {
  constructor(
    private readonly reminders: RemindersService,
    private readonly users: UsersService,
  ) {}

  private async resolveUserUuid(user: AuthenticatedUser | undefined): Promise<string> {
    if (user?.sub) return user.sub;
    const res = await this.users.findAll({ page: 1, pageSize: 1, skip: 0, take: 1 });
    const first = res.items[0];
    if (!first) ExceptionUtility.badRequest('No user context available');
    return first!.uuid;
  }

  @Post('tasks/:taskUuid/reminders')
  async create(
    @Param('taskUuid') taskUuid: string,
    @Body() dto: CreateReminderDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const uuid = await this.resolveUserUuid(user);
    return this.reminders.create(taskUuid, dto, uuid);
  }

  @Get('tasks/:taskUuid/reminders')
  async listForTask(@Param('taskUuid') taskUuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const uuid = await this.resolveUserUuid(user);
    return this.reminders.listForTask(taskUuid, uuid);
  }

  @UserScoped()
  @Get('reminders')
  async listForUser(@Query() dto: ListRemindersDto, @CurrentUser() user?: AuthenticatedUser) {
    const uuid = await this.resolveUserUuid(user);
    return this.reminders.listForUser(uuid, { upcomingOnly: dto.upcoming === 'true' });
  }

  @UserScoped()
  @Delete('reminders/:uuid')
  @HttpCode(204)
  async remove(@Param('uuid') uuid: string, @CurrentUser() user?: AuthenticatedUser) {
    const userUuid = await this.resolveUserUuid(user);
    await this.reminders.remove(uuid, userUuid);
    return null;
  }
}
