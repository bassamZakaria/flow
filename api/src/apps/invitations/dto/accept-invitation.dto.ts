import { StringField } from '@/common/decorators/field.decorators';

export class AcceptInvitationDto {
  @StringField({ minLength: 10 })
  token!: string;
}
