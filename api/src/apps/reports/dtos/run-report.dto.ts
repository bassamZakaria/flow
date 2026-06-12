import { ObjectField, StringField } from '@/common/decorators/field.decorators';

export class RunReportDto {
  @StringField({ maxLength: 64 })
  key!: string;

  @ObjectField({ optional: true })
  params?: Record<string, unknown>;
}
