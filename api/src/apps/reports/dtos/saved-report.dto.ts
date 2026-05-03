import { IsObject, IsOptional } from 'class-validator';
import { StringField } from '@/common/decorators/field.decorators';

export class CreateSavedReportDto {
  @StringField({ maxLength: 64 })
  key!: string;

  @StringField({ maxLength: 200 })
  name!: string;

  @IsObject()
  @IsOptional()
  params?: Record<string, unknown>;
}

export class UpdateSavedReportDto {
  @StringField({ optional: true, maxLength: 200 })
  name?: string;

  @IsObject()
  @IsOptional()
  params?: Record<string, unknown>;
}
