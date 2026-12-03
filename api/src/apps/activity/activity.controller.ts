import { AllowlistsService } from '@/apps/allowlists/allowlists.service';
import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ActivityService } from './activity.service';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { StringField, UUIDField, NumberField } from '@/common/decorators/field.decorators';
import { CurrentUser, AuthenticatedUser } from '@/apps/auth/current-user.decorator';

class ListActivityDto extends PaginationDto {
  @StringField({ optional: true })
  entityType?: string;

  @NumberField({ optional: true, int: true })
  entityId?: number;

  @UUIDField({ optional: true })
  actorUuid?: string;

  @UUIDField({ optional: true })
  projectUuid?: string;
}

@ApiTags('activity')
@Controller('workspaces/:workspaceUuid/activity')
export class ActivityController {
  constructor(
    private readonly activityService: ActivityService,
    private readonly allowlists: AllowlistsService,
  ) {}

  @Get()
  async list(
    @Param('workspaceUuid') _workspaceUuid: string,
    @Query() dto: ListActivityDto,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const hiddenProjectIds = await this.allowlists.hiddenProjectIdsFor(user);
    return this.activityService.list(Object.assign(dto, { workspaceId: user?.workspaceId, hiddenProjectIds }));
  }
}
