import { BooleanField, EmailField, StringField } from '@/common/decorators/field.decorators';

export class CreateUserDto {
  @EmailField()
  email!: string;

  @StringField({ maxLength: 100 })
  firstName!: string;

  @StringField({ maxLength: 100 })
  lastName!: string;

  @StringField({ optional: true, maxLength: 500 })
  avatarUrl?: string;

  @BooleanField({ optional: true })
  isActive?: boolean;
}
