import { StringField } from '@/common/decorators/field.decorators';

export class SaveIntegrationDto {
  @StringField({ maxLength: 255 })
  apiToken!: string;
}
