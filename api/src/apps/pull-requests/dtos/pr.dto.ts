import { UrlField } from '@/common/decorators/field.decorators';

export class AttachPullRequestDto {
  @UrlField({ maxLength: 1000 })
  url!: string;
}
