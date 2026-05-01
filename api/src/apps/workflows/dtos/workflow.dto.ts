import { BooleanField, EnumField, StringField, UUIDField } from '@/common/decorators/field.decorators';
import { WorkflowStatus } from '@/common/enums/workflow.enums';

export class CreateWorkflowDto {
  @StringField({ maxLength: 120 }) name!: string;
  @StringField({ maxLength: 500, optional: true, allowEmpty: true }) description?: string;
  @StringField({ maxLength: 16, optional: true }) color?: string;
  @UUIDField({ optional: true }) cloneFromVersionUuid?: string;
}

export class PatchWorkflowDto {
  @StringField({ maxLength: 120, optional: true }) name?: string;
  @StringField({ maxLength: 500, optional: true, allowEmpty: true }) description?: string;
  @StringField({ maxLength: 16, optional: true }) color?: string;
  @EnumField(() => WorkflowStatus, { optional: true }) status?: WorkflowStatus;
  @BooleanField({ optional: true }) enforceConnections?: boolean;
  @BooleanField({ optional: true }) autoMigrateOnPublish?: boolean;
}
