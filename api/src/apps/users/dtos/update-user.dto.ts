import { Transform } from 'class-transformer';
import { IsOptional, Matches } from 'class-validator';
import { BooleanField, StringField, UrlField } from '@/common/decorators/field.decorators';

// GitHub login: 1-39 chars, alphanumeric or single hyphens, no leading/trailing hyphen.
// Empty string is treated as "clear" (transformed to null).
export const GITHUB_LOGIN_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/**
 * Self-update DTO. Email is intentionally NOT updatable — it flows from the
 * Google identity. isActive is gated to system-admins at the controller layer.
 */
export class UpdateUserDto {
  @StringField({ optional: true, maxLength: 100 })
  firstName?: string;

  @StringField({ optional: true, maxLength: 100 })
  lastName?: string;

  @UrlField({ optional: true, maxLength: 500 })
  avatarUrl?: string;

  @BooleanField({ optional: true })
  isActive?: boolean;

  // GitHub username. Pass null or empty string to clear.
  @Transform(({ value }) => {
    if (value == null) return value;
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length === 0 ? null : trimmed;
  })
  @IsOptional()
  @Matches(GITHUB_LOGIN_REGEX, {
    message: 'githubLogin must be a valid GitHub username (alphanumeric or single hyphens, max 39 chars)',
  })
  githubLogin?: string | null;
}
