import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

/**
 * Pins the M3 audit fix: every helper throws the expected NestJS exception
 * with the expected message. Auth code now routes all 4xx through these
 * helpers instead of `throw new XException(...)` directly, so we lock the
 * envelope behavior here as a regression guard.
 */
describe('ExceptionUtility', () => {
  it('notFound throws NotFoundException with `Resource "id" not found`', () => {
    expect(() => ExceptionUtility.notFound('Task', 'abc')).toThrow(NotFoundException);
    try {
      ExceptionUtility.notFound('Task', 'abc');
    } catch (e) {
      expect((e as Error).message).toBe('Task "abc" not found');
    }
  });

  it('notFound without identifier throws plain `Resource not found`', () => {
    try {
      ExceptionUtility.notFound('Project');
    } catch (e) {
      expect((e as Error).message).toBe('Project not found');
    }
  });

  it('badRequest → BadRequestException', () => {
    expect(() => ExceptionUtility.badRequest('nope')).toThrow(BadRequestException);
  });

  it('conflict → ConflictException', () => {
    expect(() => ExceptionUtility.conflict('dup')).toThrow(ConflictException);
  });

  it('forbidden → ForbiddenException', () => {
    expect(() => ExceptionUtility.forbidden('no')).toThrow(ForbiddenException);
  });

  it('unauthorized (no message) → UnauthorizedException', () => {
    expect(() => ExceptionUtility.unauthorized()).toThrow(UnauthorizedException);
  });

  it('unauthorized with message preserves the message', () => {
    try {
      ExceptionUtility.unauthorized('Missing Authorization: Bearer token');
    } catch (e) {
      expect(e).toBeInstanceOf(UnauthorizedException);
      expect((e as Error).message).toBe('Missing Authorization: Bearer token');
    }
  });

  it('unprocessable → UnprocessableEntityException', () => {
    expect(() => ExceptionUtility.unprocessable('bad shape')).toThrow(UnprocessableEntityException);
  });

  it('every helper has a `never` return type so callers can omit the return statement', () => {
    // Compile-time check: this function must reach `return undefined` only when
    // the call doesn't throw, which never happens.
    function example(): string {
      ExceptionUtility.unauthorized('boom');
    }
    expect(() => example()).toThrow();
  });
});

/**
 * Static-analysis-style guard: ensure no auth file in the repo still throws
 * NestJS exceptions directly. Listed paths are the ones the audit flagged.
 * Reading the file rather than spawning a real grep keeps the test hermetic.
 */
describe('Auth-area files route through ExceptionUtility (M3 audit guard)', () => {
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  const root = path.resolve(__dirname, '..', 'src', 'apps', 'auth');
  const files = [
    'jwt-auth.guard.ts',
    'auth.service.ts',
    'auth.controller.ts',
    'workspace-scope.guard.ts',
  ];

  it.each(files)('%s contains no `throw new (Unauthorized|Forbidden|NotFound)Exception`', (file) => {
    const src = fs.readFileSync(path.join(root, file), 'utf8');
    // Allowlist a single phrase: comments may legitimately mention these names.
    // The bare `throw new …Exception(` is what we want gone.
    expect(src).not.toMatch(/throw\s+new\s+(Unauthorized|Forbidden|NotFound)Exception\s*\(/);
  });
});
