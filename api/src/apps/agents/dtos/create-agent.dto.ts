import { StringField } from '@/common/decorators/field.decorators';

export class CreateAgentDto {
  @StringField({ minLength: 2, maxLength: 60 })
  name!: string;
}
