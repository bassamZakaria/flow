import { Transform } from 'class-transformer';
import { RegexField } from '@/common/decorators/field.decorators';

export class AddAllowlistDomainDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @RegexField({
    pattern: /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/,
    maxLength: 255,
  })
  domain!: string;
}
