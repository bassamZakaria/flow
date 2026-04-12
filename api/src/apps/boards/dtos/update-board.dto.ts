import { BooleanField, StringField } from '@/common/decorators/field.decorators';

export class UpdateBoardDto {
  @StringField({ optional: true, maxLength: 120 })
  name?: string;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}
