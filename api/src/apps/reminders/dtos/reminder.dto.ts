import { IsBooleanString, IsISO8601, IsOptional } from 'class-validator';
import { StringField } from '@/common/decorators/field.decorators';

export class CreateReminderDto {
  @IsISO8601()
  triggerAt!: string;

  @StringField({ optional: true, maxLength: 500 })
  note?: string;
}

export class ListRemindersDto {
  @IsOptional()
  @IsBooleanString()
  upcoming?: string;
}
