import { BooleanField, StringField, UrlField } from '@/common/decorators/field.decorators';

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
}
