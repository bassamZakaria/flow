import { BooleanField, StringField, UUIDField } from '@/common/decorators/field.decorators';

export class CreateBoardDto {
  @UUIDField()
  projectUuid!: string;

  @StringField({ maxLength: 120 })
  name!: string;

  @BooleanField({ optional: true })
  isDefault?: boolean;
}
