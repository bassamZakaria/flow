import { NumberField, StringField, UrlField, UUIDField } from '@/common/decorators/field.decorators';

export class AttachPullRequestDto {
  @UrlField({ maxLength: 1000 })
  url!: string;
}

export class LookupPullRequestDto {
  @UUIDField()
  workspaceUuid!: string;

  @StringField({ minLength: 3, maxLength: 200 })
  repo!: string;

  @NumberField({ int: true, min: 1 })
  number!: number;
}

export interface LinkedTaskSummary {
  uuid: string;
  title: string;
  taskNumber: number;
  projectKey: string;
  projectUuid: string;
  type: string;
  overallStatus: string;
  priority: string;
}
