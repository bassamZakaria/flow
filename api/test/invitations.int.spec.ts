/**
 * Integration tests for the invitations flow: create, accept, revoke,
 * auto-accept on login, and the membership/invitation gate on login.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { mintTestToken } from './helpers/auth-token';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { InvitationsService } from '@/apps/invitations/invitations.service';
import { MailService } from '@/apps/mail/mail.service';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { InvitationMode, InvitationStatus } from '@/apps/invitations/invitation-status.enum';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';

describe('Invitations flow', () => {
  let app: INestApplication;
  let users: UsersService;
  let workspaces: WorkspacesService;
  let invitations: InvitationsService;
  let mail: MailService;
  let mailSpy: jest.SpyInstance;
  let invitationsRepo: Repository<WorkspaceInvitation>;
  let membersRepo: Repository<WorkspaceMember>;
  let workspacesRepo: Repository<Workspace>;

  let adminToken: string;
  let workspaceUuid: string;

  beforeAll(async () => {
    app = await createTestApp();
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    invitations = app.get(InvitationsService);
    mail = app.get(MailService);
    invitationsRepo = app.get<Repository<WorkspaceInvitation>>(getRepositoryToken(WorkspaceInvitation));
    membersRepo = app.get<Repository<WorkspaceMember>>(getRepositoryToken(WorkspaceMember));
    workspacesRepo = app.get<Repository<Workspace>>(getRepositoryToken(Workspace));

    const admin = await users.create({ email: 'inv-admin@test', firstName: 'Inv', lastName: 'Admin' });
    const ws = await workspaces.create({ ownerUuid: admin.uuid, name: 'Inv WS' } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;
    adminToken = (await mintTestToken(app, 'inv-admin@test')).token;
  });

  beforeEach(() => {
    mailSpy = jest.spyOn(mail, 'send').mockResolvedValue(undefined);
  });

  afterEach(() => {
    mailSpy.mockRestore();
  });

  afterAll(async () => {
    await app.close();
  });

  it('admin creates invitation for new email → Pending, Viewer role, sends mail', async () => {
    const res = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: ['newbie@external.test'] });
    expect(res.status).toBeLessThan(400);
    const results = res.body?.data?.results;
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('created');
    expect(results[0].invitation.role).toBe(WorkspaceRole.Viewer);
    expect(results[0].invitation.status).toBe(InvitationStatus.Pending);
    expect(mailSpy).toHaveBeenCalledTimes(1);
    expect(mailSpy.mock.calls[0][0].to).toBe('newbie@external.test');
  });

  it('invitation for new email → stub User row with invitedAt + immediate WorkspaceMember', async () => {
    const email = 'stub-target@external.test';
    const res = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email], role: WorkspaceRole.Member });
    expect(res.status).toBeLessThan(400);

    const stub = await users.findByEmail(email);
    expect(stub).not.toBeNull();
    expect(stub!.invitedAt).toBeInstanceOf(Date);
    expect(stub!.firstName).toBe('');
    expect(stub!.lastName).toBe('');

    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    const member = await membersRepo.findOne({
      where: { workspaceId: ws!.id, userId: stub!.id },
    });
    expect(member).not.toBeNull();
    expect(member!.role).toBe(WorkspaceRole.Member);
  });

  it('invitation for existing member → skipped-already-member', async () => {
    const existing = await users.create({ email: 'alreadymember@external.test', firstName: 'AM', lastName: 'M' });
    await workspaces.addMember(workspaceUuid, { userUuid: existing.uuid, role: WorkspaceRole.Member });

    const res = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: ['alreadymember@external.test'] });
    expect(res.status).toBeLessThan(400);
    expect(res.body?.data?.results[0].status).toBe('skipped-already-member');
    expect(mailSpy).not.toHaveBeenCalled();
  });

  it('duplicate pending invitation → skipped-already-member on retry', async () => {
    const email = 'dup@external.test';
    const first = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    expect(first.body?.data?.results[0].status).toBe('created');

    // The first invite already created a stub User + WorkspaceMember, so a
    // second invite for the same email short-circuits as already-a-member.
    const second = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    expect(second.body?.data?.results[0].status).toBe('skipped-already-member');
  });

  it('accept by token (correct user) → membership created, status Accepted', async () => {
    const email = 'accepter@external.test';
    // Create the invitation FIRST so the user has the right to log in. The
    // invite now also creates a stub User + WorkspaceMember, so we look up the
    // stub instead of creating a new user.
    const r = await invitations.create(workspaceUuid, 0, [email]);
    expect(r[0].status).toBe('created');
    const user = (await users.findByEmail(email))!;
    expect(user).not.toBeNull();
    await invitations.autoAcceptPendingForUser(user);
    const token = (await mintTestToken(app, email)).token;
    // Roll back the auto-accept side effect so we can exercise the explicit
    // POST /invitations/accept path below.
    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    await membersRepo.delete({ workspaceId: ws!.id, userId: user.id });
    const accepted = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    accepted!.status = InvitationStatus.Pending;
    accepted!.acceptedAt = null;
    await invitationsRepo.save(accepted!);

    mailSpy.mockClear();
    await invitations.resend(workspaceUuid, r[0].invitation!.uuid);
    const acceptUrl: string = mailSpy.mock.calls[0][0].html;
    const match = acceptUrl.match(/\/invite\/([^"'\s<]+)/);
    expect(match).toBeTruthy();
    const rawToken = decodeURIComponent(match![1]);

    const res = await request(app.getHttpServer())
      .post('/invitations/accept')
      .set('Authorization', `Bearer ${token}`)
      .send({ token: rawToken });
    expect(res.status).toBeLessThan(400);

    const reloaded = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    expect(reloaded?.status).toBe(InvitationStatus.Accepted);

    const membership = await membersRepo.findOne({ where: { workspaceId: ws!.id, userId: user.id } });
    expect(membership).toBeTruthy();
  });

  it('accept by token (different user email) → 400', async () => {
    const email = 'intended@external.test';
    const r = await invitations.create(workspaceUuid, 0, [email]);
    mailSpy.mockClear();
    await invitations.resend(workspaceUuid, r[0].invitation!.uuid);
    const match = (mailSpy.mock.calls[0][0].html as string).match(/\/invite\/([^"'\s<]+)/)!;
    const rawToken = decodeURIComponent(match[1]);

    // Invite already created a stub for `email`; just look it up.
    expect(await users.findByEmail(email)).not.toBeNull();
    const other = await users.create({ email: 'other@external.test', firstName: 'O', lastName: 'T' });
    // `other` must be a member to be allowed to log in under the new rule.
    await workspaces.addMember(workspaceUuid, { userUuid: other.uuid, role: WorkspaceRole.Member });
    const otherToken = (await mintTestToken(app, 'other@external.test')).token;

    const res = await request(app.getHttpServer())
      .post('/invitations/accept')
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ token: rawToken });
    expect(res.status).toBe(400);
  });

  it('accept expired invitation → 400 + row marked Expired', async () => {
    const email = 'expired@external.test';
    const r = await invitations.create(workspaceUuid, 0, [email]);
    mailSpy.mockClear();
    await invitations.resend(workspaceUuid, r[0].invitation!.uuid);
    const match = (mailSpy.mock.calls[0][0].html as string).match(/\/invite\/([^"'\s<]+)/)!;
    const rawToken = decodeURIComponent(match[1]);

    // Invite already created a stub user. Look it up; auto-accept will fire
    // (idempotent) and that's fine — we still exercise the expired path below.
    const user = (await users.findByEmail(email))!;
    expect(user).not.toBeNull();
    await invitations.autoAcceptPendingForUser(user);
    const token = (await mintTestToken(app, email)).token;

    // Roll back the auto-accept side effect, then force-expire the row.
    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    await membersRepo.delete({ workspaceId: ws!.id, userId: user.id });
    const row = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    row!.status = InvitationStatus.Pending;
    row!.acceptedAt = null;
    row!.expiresAt = new Date(Date.now() - 60_000);
    await invitationsRepo.save(row!);

    const res = await request(app.getHttpServer())
      .post('/invitations/accept')
      .set('Authorization', `Bearer ${token}`)
      .send({ token: rawToken });
    expect(res.status).toBe(400);

    const reloaded = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    expect(reloaded?.status).toBe(InvitationStatus.Expired);
  });

  it('revoke pending → Revoked; second revoke → 400', async () => {
    const email = 'revoke@external.test';
    const r = await invitations.create(workspaceUuid, 0, [email]);
    const uuid = r[0].invitation!.uuid;

    const res1 = await request(app.getHttpServer())
      .delete(`/workspaces/${workspaceUuid}/invitations/${uuid}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res1.status).toBeLessThan(400);

    const reloaded = await invitationsRepo.findOne({ where: { uuid } });
    expect(reloaded?.status).toBe(InvitationStatus.Revoked);

    const res2 = await request(app.getHttpServer())
      .delete(`/workspaces/${workspaceUuid}/invitations/${uuid}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res2.status).toBe(400);
  });

  it('PreRegister mode: row created but no mail sent', async () => {
    const res = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: ['preregister@external.test'], mode: InvitationMode.PreRegister });
    expect(res.status).toBeLessThan(400);
    expect(res.body?.data?.results[0].status).toBe('created');
    expect(res.body?.data?.results[0].invitation.mode).toBe(InvitationMode.PreRegister);
    expect(mailSpy).not.toHaveBeenCalled();
  });

  it('autoAcceptPendingForUser: pending invitation becomes Accepted', async () => {
    const email = 'autoaccept@external.test';
    const r = await invitations.create(workspaceUuid, 0, [email]);
    expect(r[0].status).toBe('created');

    // Invite already created a stub user; look it up instead of creating a new one.
    const user = (await users.findByEmail(email))!;
    expect(user).not.toBeNull();
    await invitations.autoAcceptPendingForUser(user);

    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    const membership = await membersRepo.findOne({ where: { workspaceId: ws!.id, userId: user.id } });
    expect(membership).toBeTruthy();

    const reloaded = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    expect(reloaded?.status).toBe(InvitationStatus.Accepted);
  });

  it('revoking a stub invitation removes the stub WorkspaceMember', async () => {
    const email = 'revoke-stub@external.test';
    const inviteRes = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    const invitationUuid = inviteRes.body?.data?.results?.[0]?.invitation?.uuid
      ?? inviteRes.body?.results?.[0]?.invitation?.uuid;
    expect(invitationUuid).toBeDefined();

    const stub = await users.findByEmail(email);
    expect(stub).not.toBeNull();
    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    const memberBefore = await membersRepo.findOne({
      where: { workspaceId: ws!.id, userId: stub!.id },
    });
    expect(memberBefore).not.toBeNull();

    await request(app.getHttpServer())
      .delete(`/workspaces/${workspaceUuid}/invitations/${invitationUuid}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect((r) => expect(r.status).toBeLessThan(400));

    const memberAfter = await membersRepo.findOne({
      where: { workspaceId: ws!.id, userId: stub!.id },
    });
    expect(memberAfter).toBeNull();

    const reInviteRes = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    const reResults = reInviteRes.body?.data?.results ?? reInviteRes.body?.results;
    expect(reResults?.[0]?.status).toBe('created');
  });

  it('inviting an existing user who has a pending invitation still attaches membership', async () => {
    const email = 'existing-with-pending@external.test';
    const existing = await users.create({ email, firstName: 'Ex', lastName: 'Isting' });

    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    await invitationsRepo.save(
      invitationsRepo.create({
        workspaceId: ws!.id,
        email,
        role: WorkspaceRole.Member,
        tokenHash: 'placeholder-hash-for-test-only',
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: InvitationStatus.Pending,
        mode: InvitationMode.EmailLink,
        invitedByUserId: null,
      }),
    );

    const before = await membersRepo.findOne({
      where: { workspaceId: ws!.id, userId: existing.id },
    });
    expect(before).toBeNull();

    const res = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email], role: WorkspaceRole.Member });
    const results = res.body?.data?.results ?? res.body?.results;
    expect(results?.[0]?.status).toBe('skipped-duplicate');

    const after = await membersRepo.findOne({
      where: { workspaceId: ws!.id, userId: existing.id },
    });
    expect(after).not.toBeNull();
    expect(after!.role).toBe(WorkspaceRole.Member);
  });

  it('GET /workspaces/:uuid/members lists invited stubs with invitedAt set', async () => {
    const email = 'stub-listed@external.test';
    await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });

    const res = await request(app.getHttpServer())
      .get(`/workspaces/${workspaceUuid}/members`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBeLessThan(400);
    const rows: Array<{ user: { email: string; invitedAt: string | null } }> = res.body.data;
    const found = rows.find((r) => r.user.email === email);
    expect(found).toBeDefined();
    expect(found!.user.invitedAt).not.toBeNull();
  });

  it('login claims an invited stub: invitedAt cleared, names populated', async () => {
    const email = 'stub-login@external.test';
    await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    const stub = await users.findByEmail(email);
    expect(stub!.invitedAt).toBeInstanceOf(Date);

    await users.claimInvitedStub(stub!.uuid, {
      firstName: 'Stub',
      lastName: 'Login',
      avatarUrl: 'https://example.test/avatar.png',
    });

    const claimed = await users.findByEmail(email);
    expect(claimed!.invitedAt).toBeNull();
    expect(claimed!.firstName).toBe('Stub');
    expect(claimed!.lastName).toBe('Login');
    expect(claimed!.avatarUrl).toBe('https://example.test/avatar.png');
  });

  it('removing an invited member also revokes their pending invitation', async () => {
    const email = 'remove-while-invited@external.test';
    await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    const stub = await users.findByEmail(email);
    expect(stub).not.toBeNull();

    await request(app.getHttpServer())
      .delete(`/workspaces/${workspaceUuid}/members/${stub!.uuid}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect((r) => expect(r.status).toBeLessThan(400));

    const inv = await invitationsRepo.findOne({ where: { email } });
    expect(inv!.status).toBe(InvitationStatus.Revoked);
  });

  it('squad addMember accepts an invited stub user uuid', async () => {
    const email = 'squad-stub@external.test';
    await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    const stub = await users.findByEmail(email);
    expect(stub).not.toBeNull();

    const createSquadRes = await request(app.getHttpServer())
      .post(`/squads`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ workspaceUuid, name: 'Stub-friendly squad' });
    const squadUuid = createSquadRes.body.data.uuid;
    expect(squadUuid).toBeDefined();

    const addRes = await request(app.getHttpServer())
      .post(`/squads/${squadUuid}/members`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ userUuid: stub!.uuid });
    expect(addRes.status).toBeLessThan(400);
  });
});
