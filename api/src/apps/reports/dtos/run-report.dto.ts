import { IsObject, IsOptional } from 'class-validator';
import { StringField } from '@/common/decorators/field.decorators';

export class RunReportDto {
  @StringField({ maxLength: 64 })
  key!: string;

  @IsObject()
  @IsOptional()
  params?: Record<string, unknown>;
}
