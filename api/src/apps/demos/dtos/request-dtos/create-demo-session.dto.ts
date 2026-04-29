import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import {
  DateField,
  NumberField,
  StringField,
  UUIDField,
} from '@/common/decorators/field.decorators';

export class CreateDemoSessionTaskDto {
  @UUIDField()
  taskUuid!: string;

  @NumberField({ min: 1, int: true, optional: true })
  durationMinutes?: number;

  @StringField({ optional: true, maxLength: 5000, allowEmpty: true })
  note?: string | null;
}

export class CreateDemoSessionDto {
  @UUIDField()
  projectUuid!: string;

  @StringField({ maxLength: 200 })
  title!: string;

  @DateField({ optional: true })
  heldAt?: Date;

  @NumberField({ min: 1, int: true })
  totalDurationMinutes!: number;

  @StringField({ optional: true, maxLength: 5000, allowEmpty: true })
  sessionNote?: string | null;

  @UUIDField()
  concludedByUuid!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateDemoSessionTaskDto)
  tasks!: CreateDemoSessionTaskDto[];
}
