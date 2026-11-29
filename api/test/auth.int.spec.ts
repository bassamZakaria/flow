import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { AuthService } from '@/apps/auth/auth.service';
import { __resetEnvCacheForTests, getEnv } from '@/environments';

let app: INestApplication;
let auth: AuthService;

beforeAll(async () => {
  app = await createTestApp();
  auth = app.get(AuthService);
});

afterAll(async () => {
  await app.close();
});

describe('Auth', () => {
  describe('loginWithGoogle', () => {
    it('rejects when Google client is not configured', async () => {
      await expect(auth.loginWithGoogle('any-id-token')).rejects.toThrow(/not configured/i);
    });
  });

  describe('verify', () => {
    it('reads back a signed token issued by mintTestToken', async () => {
      const { token, user } = await mintTestToken(app, 'verify@test.local', {
        firstName: 'Verify',
        lastName: 'User',
      });
      const payload = auth.verify(token);
      expect(payload.sub).toBe(user.uuid);
      expect(payload.email).toBe(user.email);
    });

    it('throws on a bogus token', () => {
      expect(() => auth.verify('not-a-valid-token')).toThrow();
    });
  });

  describe('loginAsDemoUser', () => {
    afterEach(() => {
      process.env.AUTH_DEMO_LOGIN = 'false';
      process.env.NODE_ENV = 'test';
      __resetEnvCacheForTests();
    });

    it('is disabled by default', async () => {
      delete process.env.AUTH_DEMO_LOGIN;
      __resetEnvCacheForTests();
      await mintTestToken(app, 'demo-off@test.local');
      expect(auth.providers().demo).toBe(false);
      await expect(auth.loginAsDemoUser('demo-off@test.local')).rejects.toThrow(/not found/i);
    });

    it('signs in an existing active user when enabled', async () => {
      process.env.AUTH_DEMO_LOGIN = 'true';
      __resetEnvCacheForTests();
      const { user } = await mintTestToken(app, 'sam@example.com');
      const result = await auth.loginAsDemoUser('Sam@example.com');
      expect(auth.verify(result.token).sub).toBe(user.uuid);
      await mintTestToken(app, 'real-person@test.local');
      await expect(auth.loginAsDemoUser('real-person@test.local')).rejects.toThrow(/seeded demo accounts/i);
      await expect(auth.loginAsDemoUser('chris@example.com')).rejects.toThrow(/no active account/i);
    });

    it('refuses to boot in production', () => {
      process.env.AUTH_DEMO_LOGIN = 'true';
      process.env.NODE_ENV = 'production';
      __resetEnvCacheForTests();
      expect(() => getEnv()).toThrow(/AUTH_DEMO_LOGIN is forbidden in production/);
    });
  });
});
