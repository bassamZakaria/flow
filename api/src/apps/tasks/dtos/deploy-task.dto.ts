import { DateField, StringField } from '@/common/decorators/field.decorators';

export class DeployTaskDto {
  @StringField({ maxLength: 64 })
  version!: string;

  @DateField()
  deployedAt!: Date;
}
