import { BooleanField, EmailField, StringField, UrlField } from '@/common/decorators/field.decorators';

export class CreateUserDto {
  @EmailField()
  email!: string;

  @StringField({ maxLength: 100 })
  firstName!: string;

  @StringField({ maxLength: 100 })
  lastName!: string;

  @UrlField({ optional: true, maxLength: 500 })
  avatarUrl?: string;

  @BooleanField({ optional: true })
  isActive?: boolean;
}
