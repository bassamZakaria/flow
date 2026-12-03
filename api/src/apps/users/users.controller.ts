import { UserScoped } from '@/apps/auth/workspace-scope.guard';
import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CreateUserDto } from './dtos/create-user.dto';
import { UpdateUserDto } from './dtos/update-user.dto';
import { ListUsersDto } from './dtos/list-users.dto';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';
import { SystemAdmin } from '@/apps/auth/system-admin.guard';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Post()
  @SystemAdmin()
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Get()
  @SystemAdmin()
  findAll(@Query() dto: ListUsersDto) {
    return this.usersService.findAll(dto);
  }

  @UserScoped()
  @Get(':uuid')
  findOne(@Param('uuid') uuid: string, @CurrentUser() me?: AuthenticatedUser) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    if (me!.sub !== uuid) {
      ExceptionUtility.forbidden('You may only fetch your own user record');
    }
    return this.usersService.findByUuid(uuid);
  }

  @UserScoped()
  @Patch(':uuid')
  update(
    @Param('uuid') uuid: string,
    @Body() dto: UpdateUserDto,
    @CurrentUser() me?: AuthenticatedUser,
  ) {
    if (!me?.sub) ExceptionUtility.unauthorized('Authentication required');
    if (me!.sub !== uuid) {
      ExceptionUtility.forbidden('You may only modify your own user record');
    }
    if (typeof dto.isActive === 'boolean') {
      ExceptionUtility.forbidden('isActive can only be changed by a system admin');
    }
    return this.usersService.update(uuid, dto);
  }

  @Delete(':uuid')
  @HttpCode(204)
  @SystemAdmin()
  async remove(@Param('uuid') uuid: string) {
    await this.usersService.remove(uuid);
    return null;
  }
}
