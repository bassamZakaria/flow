import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ActivityService } from './activity.service';
import { PaginationDto } from '@/common/dtos/pagination.dto';
import { StringField, UUIDField, NumberField } from '@/common/decorators/field.decorators';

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
@Controller('activity')
export class ActivityController {
  constructor(private readonly activityService: ActivityService) {}

  @Get()
  list(@Query() dto: ListActivityDto) {
    return this.activityService.list(dto);
  }
}
