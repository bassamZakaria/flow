import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UsersService } from '@/apps/users/users.service';
import { signJwt } from '@/apps/auth/jwt.util';
import { getEnv } from '@/environments';
import type { User } from '@/data-service/entities/user/user.entity';

export interface MintTestTokenResult {
  token: string;
  user: { uuid: string; email: string; firstName: string; lastName: string };
}

/**
 * Test-only: mint a JWT for the given email, creating the user if missing.
 *
 * Why: production login (`AuthService.loginWithGoogle`) requires a verified
 * Google ID token plus an invitation/membership gate. Tests need to set up
 * authenticated state directly without driving real OAuth — this helper does
 * that by signing the same JWT shape the auth service issues.
 *
 * Never expose anything like this from a non-test path.
 */
export async function mintTestToken(
  app: INestApplication,
  email: string,
  opts: { firstName?: string; lastName?: string; systemAdmin?: boolean } = {},
): Promise<MintTestTokenResult> {
  const users = app.get(UsersService);
  const normalized = email.trim().toLowerCase();

  const list = await users.findAll({
    q: normalized,
    page: 1,
    pageSize: 10,
    skip: 0,
    take: 10,
  } as Parameters<UsersService['findAll']>[0]);
  let user: User | undefined = list.items.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    const local = normalized.split('@')[0] ?? '';
    user = await users.create({
      email: normalized,
      firstName: opts.firstName ?? local,
      lastName: opts.lastName ?? '',
    });
  }

  if (opts.systemAdmin) {
    await app
      .get(DataSource)
      .query('UPDATE "user" SET is_system_admin = true WHERE id = $1', [user.id]);
  }

  const secret = getEnv().AUTH_JWT_SECRET;
  if (!secret) throw new Error('AUTH_JWT_SECRET must be set in tests');
  const token = signJwt({ sub: user.uuid, email: user.email }, secret);
  return {
    token,
    user: {
      uuid: user.uuid,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    },
  };
}
