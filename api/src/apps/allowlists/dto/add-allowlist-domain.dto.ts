import { IsString, Matches, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class AddAllowlistDomainDto {
  @IsString()
  @MaxLength(255)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @Matches(/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/, {
    message: 'Must be a valid domain (e.g., acme.test)',
  })
  domain!: string;
}
