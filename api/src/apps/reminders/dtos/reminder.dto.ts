import {
  BooleanStringField,
  IsoDateField,
  StringField,
} from '@/common/decorators/field.decorators';

export class CreateReminderDto {
  @IsoDateField()
  triggerAt!: string;

  @StringField({ optional: true, maxLength: 500 })
  note?: string;
}

export class ListRemindersDto {
  @BooleanStringField({ optional: true })
  upcoming?: string;
}
