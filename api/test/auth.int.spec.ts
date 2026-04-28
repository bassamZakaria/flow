import { INestApplication } from '@nestjs/common';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { AuthService } from '@/apps/auth/auth.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { InvitationsService } from '@/apps/invitations/invitations.service';
import { MailService } from '@/apps/mail/mail.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';

let app: INestApplication;
let users: UsersService;
let auth: AuthService;
let workspaces: WorkspacesService;
let invitations: InvitationsService;
let mailSpy: jest.SpyInstance;
let workspaceUuid: string;
let counter = 0;

function uniqueEmail(prefix: string) {
  return `${prefix}-${++counter}@test.local`;
}

beforeAll(async () => {
  app = await createTestApp();
  users = app.get(UsersService);
  auth = app.get(AuthService);
  workspaces = app.get(WorkspacesService);
  invitations = app.get(InvitationsService);
  const mail = app.get(MailService);
  mailSpy = jest.spyOn(mail, 'send').mockResolvedValue(undefined);

  // Set up a host workspace whose owner is automatically a member.
  // All membership-passing tests reuse this workspace.
  const owner = await users.create({ email: 'auth-owner@test.local', firstName: 'Auth', lastName: 'Owner' });
  const ws = await workspaces.create({ ownerUuid: owner.uuid, name: 'Auth WS' } as Parameters<WorkspacesService['create']>[0]);
  workspaceUuid = ws.uuid;
});

afterAll(async () => {
  mailSpy?.mockRestore();
  await app.close();
});

describe('Auth', () => {
  describe('loginByEmail', () => {
    it('issues a JWT for an existing member', async () => {
      const email = uniqueEmail('login');
      const user = await users.create({ email, firstName: 'Login', lastName: 'User' });
      await workspaces.addMember(workspaceUuid, { userUuid: user.uuid, role: WorkspaceRole.Member });

      const result = await auth.loginByEmail(email);

      expect(result.token).toBeTruthy();
      expect(result.user.uuid).toBe(user.uuid);
      expect(result.user.email).toBe(email);
      expect(result.user.firstName).toBe('Login');
    });

    it('is case-insensitive on the lookup email', async () => {
      const email = uniqueEmail('casesensitive');
      const user = await users.create({ email, firstName: 'Case', lastName: 'Test' });
      await workspaces.addMember(workspaceUuid, { userUuid: user.uuid, role: WorkspaceRole.Member });

      const result = await auth.loginByEmail(email.toUpperCase());

      expect(result.user.email).toBe(email);
    });

    it('rejects an unknown email with no pending invitation', async () => {
      await expect(auth.loginByEmail('strange-stranger@test.local')).rejects.toThrow(
        /not a member/i,
      );
    });

    it('rejects a known user who is not a member and has no pending invitation', async () => {
      const email = uniqueEmail('orphan');
      await users.create({ email, firstName: 'Orphan', lastName: 'User' });

      await expect(auth.loginByEmail(email)).rejects.toThrow(/not a member/i);
    });

    it('allows an unknown email with a pending invitation (creates the user)', async () => {
      const email = uniqueEmail('first-login');
      const r = await invitations.create(workspaceUuid, 0, [email]);
      expect(r[0].status).toBe('created');

      const result = await auth.loginByEmail(email);

      expect(result.token).toBeTruthy();
      expect(result.user.email).toBe(email);
    });

    it('verify() reads back a signed token', async () => {
      const email = uniqueEmail('verify');
      const user = await users.create({ email, firstName: 'Verify', lastName: 'User' });
      await workspaces.addMember(workspaceUuid, { userUuid: user.uuid, role: WorkspaceRole.Member });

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
