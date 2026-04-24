/**
 * Integration tests for the invitations flow: create, accept, revoke, auto-accept on login,
 * and @acme.test domain auto-admit on workspace opt-in.
 */
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { createTestApp } from './helpers/test-app';
import { UsersService } from '@/apps/users/users.service';
import { WorkspacesService } from '@/apps/workspaces/workspaces.service';
import { AuthService } from '@/apps/auth/auth.service';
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
  let auth: AuthService;
  let invitations: InvitationsService;
  let mail: MailService;
  let mailSpy: jest.SpyInstance;
  let invitationsRepo: Repository<WorkspaceInvitation>;
  let membersRepo: Repository<WorkspaceMember>;
  let workspacesRepo: Repository<Workspace>;

  let adminToken: string;
  let workspaceUuid: string;

  beforeAll(async () => {
    app = await createTestApp({ authEnabled: true });
    users = app.get(UsersService);
    workspaces = app.get(WorkspacesService);
    auth = app.get(AuthService);
    invitations = app.get(InvitationsService);
    mail = app.get(MailService);
    invitationsRepo = app.get<Repository<WorkspaceInvitation>>(getRepositoryToken(WorkspaceInvitation));
    membersRepo = app.get<Repository<WorkspaceMember>>(getRepositoryToken(WorkspaceMember));
    workspacesRepo = app.get<Repository<Workspace>>(getRepositoryToken(Workspace));

    const admin = await users.create({ email: 'inv-admin@test', firstName: 'Inv', lastName: 'Admin' });
    const ws = await workspaces.create({ ownerUuid: admin.uuid, name: 'Inv WS' } as Parameters<WorkspacesService['create']>[0]);
    workspaceUuid = ws.uuid;
    adminToken = (await auth.loginByEmail('inv-admin@test')).token;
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

  it('duplicate pending invitation → skipped-duplicate', async () => {
    const email = 'dup@external.test';
    const first = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    expect(first.body?.data?.results[0].status).toBe('created');

    const second = await request(app.getHttpServer())
      .post(`/workspaces/${workspaceUuid}/invitations`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ emails: [email] });
    expect(second.body?.data?.results[0].status).toBe('skipped-duplicate');
  });

  it('accept by token (correct user) → membership created, status Accepted', async () => {
    const email = 'accepter@external.test';
    // Create the user + obtain a token BEFORE the invitation exists so that
    // login's autoAcceptPendingForUser doesn't accept it behind our back.
    const user = await users.create({ email, firstName: 'Acc', lastName: 'Ept' });
    const token = (await auth.loginByEmail(email)).token;

    const r = await invitations.create(workspaceUuid, 0, [email]);
    expect(r[0].status).toBe('created');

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

    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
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

    await users.create({ email, firstName: 'Int', lastName: 'End' });
    await users.create({ email: 'other@external.test', firstName: 'O', lastName: 'T' });
    const otherToken = (await auth.loginByEmail('other@external.test')).token;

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

    // Force-expire row
    const row = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    row!.expiresAt = new Date(Date.now() - 60_000);
    await invitationsRepo.save(row!);

    await users.create({ email, firstName: 'Ex', lastName: 'P' });
    const token = (await auth.loginByEmail(email)).token;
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

  it('auto-accept on login: pending invitation becomes Accepted after loginByEmail', async () => {
    const email = 'autoaccept@external.test';
    const r = await invitations.create(workspaceUuid, 0, [email]);
    expect(r[0].status).toBe('created');

    const user = await users.create({ email, firstName: 'Auto', lastName: 'Acc' });
    await auth.loginByEmail(email);

    const ws = await workspacesRepo.findOne({ where: { uuid: workspaceUuid } });
    const membership = await membersRepo.findOne({ where: { workspaceId: ws!.id, userId: user.id } });
    expect(membership).toBeTruthy();

    const reloaded = await invitationsRepo.findOne({ where: { uuid: r[0].invitation!.uuid } });
    expect(reloaded?.status).toBe(InvitationStatus.Accepted);
  });

  it('@acme.test auto-admit: Viewer membership created when autoAdmitAcmeDomain=true', async () => {
    const owner = await users.create({ email: 'acme-owner@test', firstName: 'M', lastName: 'O' });
    const ws = await workspaces.create({ ownerUuid: owner.uuid, name: 'Acme WS' } as Parameters<WorkspacesService['create']>[0]);
    // default is true for autoAdmitAcmeDomain

    const acmeUser = await users.create({ email: 'alpha@acme.test', firstName: 'Alpha', lastName: 'M' });
    await auth.loginByEmail('alpha@acme.test');

    const wsRow = await workspacesRepo.findOne({ where: { uuid: ws.uuid } });
    const membership = await membersRepo.findOne({ where: { workspaceId: wsRow!.id, userId: acmeUser.id } });
    expect(membership).toBeTruthy();
    expect(membership?.role).toBe(WorkspaceRole.Viewer);
  });

  it('@acme.test auto-admit disabled: no membership created when autoAdmitAcmeDomain=false', async () => {
    const owner = await users.create({ email: 'noadmit-owner@test', firstName: 'N', lastName: 'A' });
    const ws = await workspaces.create({ ownerUuid: owner.uuid, name: 'NoAdmit WS' } as Parameters<WorkspacesService['create']>[0]);
    const wsRow = await workspacesRepo.findOne({ where: { uuid: ws.uuid } });
    wsRow!.autoAdmitAcmeDomain = false;
    await workspacesRepo.save(wsRow!);

    const acmeUser = await users.create({ email: 'beta@acme.test', firstName: 'Beta', lastName: 'M' });
    await auth.loginByEmail('beta@acme.test');

    const membership = await membersRepo.findOne({ where: { workspaceId: wsRow!.id, userId: acmeUser.id } });
    expect(membership).toBeNull();
  });
});
