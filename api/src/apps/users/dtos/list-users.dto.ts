import { PaginationDto } from '@/common/dtos/pagination.dto';
import { BooleanField, StringField } from '@/common/decorators/field.decorators';

export class ListUsersDto extends PaginationDto {
  @StringField({ optional: true })
  q?: string;

  @BooleanField({ optional: true })
  isActive?: boolean;
}
