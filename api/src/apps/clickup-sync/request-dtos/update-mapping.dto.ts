import { ObjectField } from '@/common/decorators/field.decorators';

export class UpdateMappingDto {
  // { "<clickup status name>": "<TaskOverallStatus>" } — values validated in the service.
  @ObjectField()
  statusOverrides!: Record<string, string>;
}
