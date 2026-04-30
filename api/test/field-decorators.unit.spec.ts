import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  BooleanStringField,
  EmailField,
  IsoDateField,
  IsInField,
  NestedField,
  ObjectField,
  RegexField,
} from '@/common/decorators/field.decorators';

/**
 * M4 audit guard: pin behavior of the new field decorators added in this
 * PR. Each test asserts both the success and failure shapes so future tweaks
 * to the decorator implementation cannot silently relax validation.
 */

class WithRegex {
  @RegexField({
    pattern: /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/,
    maxLength: 255,
  })
  domain!: string;
}

class WithIn {
  @IsInField({ values: ['MENTION', 'COMMENT', 'ASSIGNED'] as const, optional: true })
  type?: 'MENTION' | 'COMMENT' | 'ASSIGNED';
}

class Inner {
  @EmailField()
  email!: string;
}

class WithNested {
  @NestedField({ type: () => Inner, isArray: true, arrayMinSize: 1, arrayMaxSize: 3 })
  invitees!: Inner[];
}

class WithObject {
  @ObjectField({ optional: true })
  meta?: Record<string, unknown>;
}

class WithBoolStr {
  @BooleanStringField({ optional: true })
  flag?: string;
}

class WithIso {
  @IsoDateField()
  triggerAt!: string;
}

class WithEmail {
  @EmailField({ each: true, arrayMinSize: 1, arrayMaxSize: 2 })
  recipients!: string[];
}

describe('Field decorators (M4 audit fix)', () => {
  describe('RegexField', () => {
    it('accepts a valid value', () => {
      const dto = plainToInstance(WithRegex, { domain: 'acme.test' });
      expect(validateSync(dto)).toHaveLength(0);
    });
    it('rejects a value that does not match the pattern', () => {
      const dto = plainToInstance(WithRegex, { domain: 'NOT VALID' });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
  });

  describe('IsInField', () => {
    it('accepts a value in the set', () => {
      const dto = plainToInstance(WithIn, { type: 'MENTION' });
      expect(validateSync(dto)).toHaveLength(0);
    });
    it('rejects a value outside the set', () => {
      const dto = plainToInstance(WithIn, { type: 'OTHER' });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
    it('accepts missing value when optional', () => {
      const dto = plainToInstance(WithIn, {});
      expect(validateSync(dto)).toHaveLength(0);
    });
  });

  describe('NestedField', () => {
    it('accepts a valid array of nested DTOs', () => {
      const dto = plainToInstance(WithNested, {
        invitees: [{ email: 'a@example.com' }, { email: 'b@example.com' }],
      });
      expect(validateSync(dto)).toHaveLength(0);
    });
    it('rejects when nested DTO is invalid', () => {
      const dto = plainToInstance(WithNested, { invitees: [{ email: 'not-an-email' }] });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
    it('rejects when array is empty (arrayMinSize)', () => {
      const dto = plainToInstance(WithNested, { invitees: [] });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
    it('rejects when array exceeds arrayMaxSize', () => {
      const dto = plainToInstance(WithNested, {
        invitees: [
          { email: 'a@x' },
          { email: 'b@x' },
          { email: 'c@x' },
          { email: 'd@x' },
        ],
      });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
  });

  describe('ObjectField', () => {
    it('accepts a plain object', () => {
      const dto = plainToInstance(WithObject, { meta: { foo: 'bar' } });
      expect(validateSync(dto)).toHaveLength(0);
    });
    it('rejects a non-object value', () => {
      const dto = plainToInstance(WithObject, { meta: 'hello' });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
    it('accepts a missing value when optional', () => {
      const dto = plainToInstance(WithObject, {});
      expect(validateSync(dto)).toHaveLength(0);
    });
  });

  describe('BooleanStringField', () => {
    it('accepts the string "true" or "false"', () => {
      expect(validateSync(plainToInstance(WithBoolStr, { flag: 'true' }))).toHaveLength(0);
      expect(validateSync(plainToInstance(WithBoolStr, { flag: 'false' }))).toHaveLength(0);
    });
    it('rejects non-boolean strings', () => {
      const dto = plainToInstance(WithBoolStr, { flag: 'yes' });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
  });

  describe('IsoDateField', () => {
    it('accepts an ISO-8601 string', () => {
      const dto = plainToInstance(WithIso, { triggerAt: '2026-04-30T12:00:00Z' });
      expect(validateSync(dto)).toHaveLength(0);
    });
    it('rejects a non-ISO date', () => {
      const dto = plainToInstance(WithIso, { triggerAt: 'tomorrow' });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
  });

  describe('EmailField (array form)', () => {
    it('accepts an array of valid emails within bounds', () => {
      const dto = plainToInstance(WithEmail, { recipients: ['a@x.io', 'b@x.io'] });
      expect(validateSync(dto)).toHaveLength(0);
    });
    it('rejects when one entry is not an email', () => {
      const dto = plainToInstance(WithEmail, { recipients: ['a@x.io', 'nope'] });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
    it('rejects when array exceeds arrayMaxSize', () => {
      const dto = plainToInstance(WithEmail, { recipients: ['a@x', 'b@x', 'c@x'] });
      expect(validateSync(dto).length).toBeGreaterThan(0);
    });
  });
});

/**
 * Static-analysis guard pinning M4: every DTO file the audit flagged must no
 * longer import directly from `class-validator`. tasks/dtos/request-dtos
 * remains an exception because of recurrence + dependency-type unions that
 * the field-decorator set doesn't yet model — leave a note when adding.
 */
describe('No DTO outside the chokepoint imports class-validator (M4 audit guard)', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const root = path.resolve(__dirname, '..', 'src');
  const files = [
    'common/dtos/pagination.dto.ts',
    'apps/saved-views/dtos/view-config.dto.ts',
    'apps/saved-views/dtos/saved-view.dto.ts',
    'apps/workflows/workflow-migration.controller.ts',
    'apps/workflows/dtos/workflow-version.dto.ts',
    'apps/permissions/dto/update-permissions.dto.ts',
    'apps/allowlists/dto/add-allowlist-domain.dto.ts',
    'apps/demos/dtos/request-dtos/create-demo-session.dto.ts',
    'apps/notifications/dtos/list-notifications.dto.ts',
    'apps/reminders/dtos/reminder.dto.ts',
    'apps/invitations/dto/create-invitations.dto.ts',
    'apps/invitations/dto/accept-invitation.dto.ts',
  ];
  it.each(files)('%s does not import from class-validator', (file) => {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    expect(src).not.toMatch(/from ['"]class-validator['"]/);
  });
});
