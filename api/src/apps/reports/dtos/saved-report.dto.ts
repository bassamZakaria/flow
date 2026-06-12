import { ObjectField, StringField } from '@/common/decorators/field.decorators';

export class CreateSavedReportDto {
  @StringField({ maxLength: 64 })
  key!: string;

  @StringField({ maxLength: 200 })
  name!: string;

  @ObjectField({ optional: true })
  params?: Record<string, unknown>;
}

export class UpdateSavedReportDto {
  @StringField({ optional: true, maxLength: 200 })
  name?: string;

  @ObjectField({ optional: true })
  params?: Record<string, unknown>;
}
