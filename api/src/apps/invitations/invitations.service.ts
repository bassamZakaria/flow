import { createHash, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { InvitationMode, InvitationStatus } from './invitation-status.enum';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { MailService } from '@/apps/mail/mail.service';
import { buildInvitationEmail } from '@/apps/mail/templates/invitation';
import { getEnv } from '@/environments';
import { signJwt, verifyJwt, JwtPayload } from '@/apps/auth/jwt.util';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

const EXPIRY_DAYS = 7;
const EXPIRY_SECONDS = EXPIRY_DAYS * 24 * 60 * 60;

export interface InvitationResult {
  email: string;
  status: 'created' | 'skipped-already-member' | 'skipped-duplicate' | 'error';
  invitation?: WorkspaceInvitation;
  message?: string;
}

interface InvitationTokenPayload extends JwtPayload {
  invitationUuid: string;
  workspaceUuid: string;
}

@Injectable()
export class InvitationsService {
  constructor(
    @InjectRepository(WorkspaceInvitation) private readonly invites: Repository<WorkspaceInvitation>,
    @InjectRepository(Workspace) private readonly workspaces: Repository<Workspace>,
    @InjectRepository(WorkspaceMember) private readonly members: Repository<WorkspaceMember>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  async create(
    workspaceUuid: string,
    inviterUserId: number,
    emails: string[],
    role: WorkspaceRole = WorkspaceRole.Viewer,
    mode: InvitationMode = InvitationMode.EmailLink,
  ): Promise<InvitationResult[]> {
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', workspaceUuid);

    // An invitation must never grant OWNER — otherwise an admin (who can invite)
    // could mint a co-owner and escalate above their own role.
    if (role === WorkspaceRole.Owner) {
      ExceptionUtility.forbidden('Cannot invite a member as OWNER');
    }

    const inviter = inviterUserId
      ? await this.users.findOne({ where: { id: inviterUserId } })
      : null;
    const results: InvitationResult[] = [];

    for (const rawEmail of emails) {
      const email = rawEmail.trim().toLowerCase();
      try {
        let user = await this.users.findOne({ where: { email } });
        if (user) {
          const membership = await this.members.findOne({
            where: { workspaceId: ws.id, userId: user.id },
          });
          if (membership) {
            results.push({ email, status: 'skipped-already-member' });
            continue;
          }
        }

        const pending = await this.invites.findOne({
          where: { workspaceId: ws.id, email, status: InvitationStatus.Pending },
        });

        if (!user) {
          user = await this.users.save(
            this.users.create({
              email,
              firstName: '',
              lastName: '',
              isActive: true,
              invitedAt: new Date(),
            }),
          );
        }

        await this.attachMembership(ws.id, user.id, role);

        if (pending) {
          results.push({ email, status: 'skipped-duplicate', invitation: pending });
          continue;
        }

        const { invitation, rawToken } = await this.issue(ws, email, role, mode, inviter);
        if (mode === InvitationMode.EmailLink) {
          await this.sendMail(invitation, ws.name, inviter?.firstName ?? 'Someone', rawToken);
        }
        await this.audit.log({
          action: mode === InvitationMode.EmailLink
            ? AuditAction.InvitationSent
            : AuditAction.InvitationPreRegistered,
          workspaceUuid: ws.uuid,
          resourceType: 'Invitation',
          resourceUuid: invitation.uuid,
          metadata: { email, role },
        });
        results.push({ email, status: 'created', invitation });
      } catch (err) {
        results.push({ email, status: 'error', message: (err as Error).message });
      }
    }

    return results;
  }

  async listPending(workspaceUuid: string, status?: InvitationStatus): Promise<WorkspaceInvitation[]> {
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', workspaceUuid);
    return this.invites.find({
      where: { workspaceId: ws.id, ...(status ? { status } : { status: InvitationStatus.Pending }) },
      relations: { invitedBy: true },
      order: { createdAt: 'DESC' },
    });
  }

  async revoke(workspaceUuid: string, invitationUuid: string): Promise<void> {
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', workspaceUuid);
    const invitation = await this.invites.findOne({
      where: { uuid: invitationUuid, workspaceId: ws.id },
    });
    if (!invitation) ExceptionUtility.notFound('Invitation', invitationUuid);
    if (invitation.status !== InvitationStatus.Pending) {
      ExceptionUtility.badRequest(`Cannot revoke: status is ${invitation.status}`);
    }
    invitation.status = InvitationStatus.Revoked;
    await this.invites.save(invitation);

    const stub = await this.users.findOne({
      where: { email: invitation.email.toLowerCase() },
    });
    if (stub && stub.invitedAt) {
      await this.members.delete({ workspaceId: ws.id, userId: stub.id });
    }

    await this.audit.log({
      action: AuditAction.InvitationRevoked,
      workspaceUuid: ws.uuid,
      resourceType: 'Invitation',
      resourceUuid: invitation.uuid,
      metadata: { email: invitation.email },
    });
  }

  async resend(workspaceUuid: string, invitationUuid: string): Promise<void> {
    const ws = await this.workspaces.findOne({ where: { uuid: workspaceUuid } });
    if (!ws) ExceptionUtility.notFound('Workspace', workspaceUuid);
    const invitation = await this.invites.findOne({
      where: { uuid: invitationUuid, workspaceId: ws.id },
      relations: { invitedBy: true },
    });
    if (!invitation) ExceptionUtility.notFound('Invitation', invitationUuid);
    if (invitation.status !== InvitationStatus.Pending) {
      ExceptionUtility.badRequest(`Cannot resend: status is ${invitation.status}`);
    }
    const rawToken = this.signToken({
      invitationUuid: invitation.uuid,
      email: invitation.email,
      workspaceUuid: ws.uuid,
    });
    invitation.tokenHash = hashToken(rawToken);
    invitation.expiresAt = new Date(Date.now() + EXPIRY_SECONDS * 1000);
    await this.invites.save(invitation);
    await this.sendMail(invitation, ws.name, invitation.invitedBy?.firstName ?? 'Someone', rawToken);
    await this.audit.log({
      action: AuditAction.InvitationResent,
      workspaceUuid: ws.uuid,
      resourceType: 'Invitation',
      resourceUuid: invitation.uuid,
      metadata: { email: invitation.email },
    });
  }

  async acceptByToken(token: string, acceptingUserId: number): Promise<{ workspaceUuid: string }> {
    let payload: InvitationTokenPayload;
    try {
      payload = verifyJwt(token, this.secret()) as InvitationTokenPayload;
    } catch {
      ExceptionUtility.badRequest('Invalid or expired invitation token');
    }
    const invitation = await this.invites.findOne({ where: { uuid: payload.invitationUuid } });
    if (!invitation) ExceptionUtility.notFound('Invitation', payload.invitationUuid);
    if (invitation.status !== InvitationStatus.Pending) {
      ExceptionUtility.badRequest(`Invitation is ${invitation.status}`);
    }
    if (invitation.expiresAt.getTime() < Date.now()) {
      invitation.status = InvitationStatus.Expired;
      await this.invites.save(invitation);
      ExceptionUtility.badRequest('Invitation expired');
    }
    if (hashToken(token) !== invitation.tokenHash) {
      ExceptionUtility.badRequest('Invitation token does not match');
    }
    const user = await this.users.findOne({ where: { id: acceptingUserId } });
    if (!user) ExceptionUtility.notFound('User', String(acceptingUserId));
    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      ExceptionUtility.badRequest('This invitation is for a different email address');
    }
    const ws = await this.workspaces.findOne({ where: { id: invitation.workspaceId } });
    if (!ws) ExceptionUtility.notFound('Workspace');

    await this.attachMembership(ws.id, user.id, invitation.role);
    invitation.status = InvitationStatus.Accepted;
    invitation.acceptedAt = new Date();
    // Revoke the token so it can never be replayed even if the row's status is
    // ever flipped back to Pending by an admin tool / migration / future bug.
    invitation.tokenHash = '';
    await this.invites.save(invitation);
    await this.audit.log({
      action: AuditAction.InvitationAccepted,
      workspaceUuid: ws.uuid,
      actorUserUuid: user.uuid,
      resourceType: 'Invitation',
      resourceUuid: invitation.uuid,
      metadata: { email: invitation.email, role: invitation.role },
    });
    await this.audit.log({
      action: AuditAction.MemberAdded,
      workspaceUuid: ws.uuid,
      actorUserUuid: user.uuid,
      resourceType: 'Member',
      resourceUuid: user.uuid,
      metadata: { role: invitation.role, via: 'invitation' },
    });
    return { workspaceUuid: ws.uuid };
  }

  /** Used by AuthService on login: auto-accept pending invitations for this email. */
  async autoAcceptPendingForUser(user: User): Promise<void> {
    const pending = await this.invites.find({
      where: { email: user.email.toLowerCase(), status: InvitationStatus.Pending },
    });
    for (const invitation of pending) {
      const ws = await this.workspaces.findOne({ where: { id: invitation.workspaceId } });
      if (invitation.expiresAt.getTime() < Date.now()) {
        invitation.status = InvitationStatus.Expired;
        await this.invites.save(invitation);
        await this.audit.log({
          action: AuditAction.InvitationExpired,
          workspaceUuid: ws?.uuid ?? null,
          resourceType: 'Invitation',
          resourceUuid: invitation.uuid,
          metadata: { email: invitation.email },
        });
        continue;
      }
      await this.attachMembership(invitation.workspaceId, user.id, invitation.role);
      invitation.status = InvitationStatus.Accepted;
      invitation.acceptedAt = new Date();
      await this.invites.save(invitation);
      await this.audit.log({
        action: AuditAction.InvitationAccepted,
        workspaceUuid: ws?.uuid ?? null,
        actorUserUuid: user.uuid,
        resourceType: 'Invitation',
        resourceUuid: invitation.uuid,
        metadata: { email: invitation.email, role: invitation.role },
      });
      await this.audit.log({
        action: AuditAction.MemberAdded,
        workspaceUuid: ws?.uuid ?? null,
        actorUserUuid: user.uuid,
        resourceType: 'Member',
        resourceUuid: user.uuid,
        metadata: { role: invitation.role, via: 'invitation' },
      });
    }
  }

  private async attachMembership(workspaceId: number, userId: number, role: WorkspaceRole): Promise<void> {
    // Defence in depth for every membership-granting path (fresh invite, accept,
    // auto-accept, direct add): OWNER is only ever set at workspace creation, so
    // a stored/legacy OWNER invitation must not mint a second owner on accept.
    const effectiveRole = role === WorkspaceRole.Owner ? WorkspaceRole.Admin : role;
    if ((await this.users.findOneBy({ id: userId }))?.isAgent) {
      ExceptionUtility.forbidden('Agents belong to the workspace that created them');
    }
    const existing = await this.members.findOne({ where: { workspaceId, userId } });
    if (existing) return;
    await this.members.save(this.members.create({ workspaceId, userId, role: effectiveRole }));
  }

  private async issue(
    ws: Workspace,
    email: string,
    role: WorkspaceRole,
    mode: InvitationMode,
    inviter: User | null,
  ): Promise<{ invitation: WorkspaceInvitation; rawToken: string }> {
    const uuid = randomUUID();
    const expiresAt = new Date(Date.now() + EXPIRY_SECONDS * 1000);
    const rawToken = this.signToken({ invitationUuid: uuid, email, workspaceUuid: ws.uuid });
    const invitation = this.invites.create({
      uuid,
      workspaceId: ws.id,
      email,
      role,
      tokenHash: hashToken(rawToken),
      expiresAt,
      status: InvitationStatus.Pending,
      mode,
      invitedByUserId: inviter?.id ?? null,
    });
    const saved = await this.invites.save(invitation);
    return { invitation: saved, rawToken };
  }

  private signToken(payload: { invitationUuid: string; email: string; workspaceUuid: string }): string {
    return signJwt(
      { sub: payload.invitationUuid, email: payload.email, invitationUuid: payload.invitationUuid, workspaceUuid: payload.workspaceUuid },
      this.secret(),
      EXPIRY_SECONDS,
    );
  }

  private secret(): string {
    return getEnv().AUTH_JWT_SECRET;
  }

  private async sendMail(
    invitation: WorkspaceInvitation,
    workspaceName: string,
    inviterName: string,
    rawToken: string,
  ): Promise<void> {
    const acceptUrl = `${getEnv().WEB_APP_URL}/invite/${encodeURIComponent(rawToken)}`;
    const { subject, html, text } = buildInvitationEmail({
      workspaceName,
      inviterName,
      role: invitation.role,
      acceptUrl,
    });
    await this.mail.send({ to: invitation.email, subject, html, text });
  }
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}
