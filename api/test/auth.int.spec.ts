import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { AuthService } from '@/apps/auth/auth.service';

let app: INestApplication;
let users: UsersService;
let auth: AuthService;
let counter = 0;

function uniqueEmail(prefix: string) {
  return `${prefix}-${++counter}@test.local`;
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  auth = app.get(AuthService);
});

afterAll(async () => {
  await app.close();
});

describe('Auth', () => {
  describe('loginByEmail', () => {
    it('issues a JWT for an existing user', async () => {
      const email = uniqueEmail('login');
      const user = await users.create({ email, firstName: 'Login', lastName: 'User' });

      const result = await auth.loginByEmail(email);

      expect(result.token).toBeTruthy();
      expect(result.user.uuid).toBe(user.uuid);
      expect(result.user.email).toBe(email);
      expect(result.user.firstName).toBe('Login');
    });

    it('is case-insensitive on the lookup email', async () => {
      const email = uniqueEmail('casesensitive');
      await users.create({ email, firstName: 'Case', lastName: 'Test' });

      const result = await auth.loginByEmail(email.toUpperCase());

      expect(result.user.email).toBe(email);
    });

    it('auto-creates a user for an unknown email and issues a JWT (MVP behavior)', async () => {
      const result = await auth.loginByEmail('autonew@test.local');
      expect(result.token).toBeTruthy();
      expect(result.user.email).toBe('autonew@test.local');
      expect(result.user.uuid).toBeTruthy();
    });

    it('verify() reads back a signed token', async () => {
      const email = uniqueEmail('verify');
      const user = await users.create({ email, firstName: 'Verify', lastName: 'User' });

      const { token } = await auth.loginByEmail(email);
      const payload = auth.verify(token);

      expect(payload.sub).toBe(user.uuid);
      expect(payload.email).toBe(email);
    });

    it('verify() throws on a bogus token', () => {
      expect(() => auth.verify('not-a-valid-token')).toThrow();
    });
  });

  describe('loginWithGoogle', () => {
    it('rejects when Google client is not configured', async () => {
      await expect(auth.loginWithGoogle('any-id-token')).rejects.toThrow(
        /not configured/i,
      );
    });
  });
});
