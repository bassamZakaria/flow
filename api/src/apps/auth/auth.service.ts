import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OAuth2Client } from 'google-auth-library';
import { UsersService } from '../users/users.service';
import { InvitationsService } from '../invitations/invitations.service';
import { signJwt, verifyJwt, JwtPayload } from './jwt.util';
import { getEnv } from '@/environments';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { WorkspaceInvitation } from '@/data-service/entities/workspace/workspace-invitation.entity';
import { InvitationStatus } from '@/apps/invitations/invitation-status.enum';
import { User } from '@/data-service/entities/user/user.entity';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

export interface AuthResult {
  token: string;
  user: { uuid: string; email: string; firstName: string; lastName: string; avatarUrl?: string | null };
}

const NOT_A_MEMBER_MESSAGE =
  'This email is not a member of any workspace. Ask an admin to invite you.';

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client | null = null;

  constructor(
    private readonly usersService: UsersService,
    private readonly invitations: InvitationsService,
    @InjectRepository(Workspace) private readonly workspaces: Repository<Workspace>,
    @InjectRepository(WorkspaceMember) private readonly members: Repository<WorkspaceMember>,
    @InjectRepository(WorkspaceInvitation) private readonly invites: Repository<WorkspaceInvitation>,
    private readonly audit: AuditService,
  ) {
    const env = getEnv();
    if (env.GOOGLE_CLIENT_ID) {
      this.googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);
    }
  }

  /**
   * Login by email. Allowed only if the email is already a workspace member,
   * or has a pending non-expired invitation. New users cannot self-onboard —
   * they must be invited.
   */
  async loginByEmail(email: string): Promise<AuthResult> {
    const normalized = email.trim().toLowerCase();
    this.assertDomainAllowed(normalized);

    const list = await this.usersService.findAll({
      q: normalized,
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<UsersService['findAll']>[0]);
    const existing = list.items.find((u) => u.email.toLowerCase() === normalized);

    let user = existing;
    if (!user) {
      // No account yet — only allowed if a pending invitation exists for this email.
      await this.assertInvitedOrFail(normalized);
      const local = normalized.split('@')[0] ?? '';
      const created = await this.usersService.create({
        email: normalized,
        firstName: local || normalized,
        lastName: '',
      });
      user = created as unknown as typeof user;
    } else {
      await this.assertMemberOrInvited(user as unknown as User, normalized);
    }

    await this.applyLoginSideEffects(user! as unknown as User);
    await this.audit.log({
      action: AuditAction.AuthLogin,
      actorUserUuid: user!.uuid,
      workspaceUuid: null,
      metadata: { email: user!.email },
    });
    return this.issueToken(user!);
  }

  private assertDomainAllowed(email: string): void {
    const env = getEnv();
    if (!env.AUTH_ALLOWED_DOMAIN) return;
    const domain = email.split('@')[1]?.toLowerCase();
    const allowed = env.AUTH_ALLOWED_DOMAIN.split(',').map((d) => d.trim().toLowerCase()).filter(Boolean);
    if (!domain || !allowed.includes(domain)) {
      ExceptionUtility.forbidden(
        `Email domain @${domain ?? ''} is not allowed. Only ${env.AUTH_ALLOWED_DOMAIN} can sign in.`,
      );
    }
  }

  /** Existing user must already be a member somewhere, or have a pending invite for this email. */
  private async assertMemberOrInvited(user: User, normalizedEmail: string): Promise<void> {
    const membership = await this.members.findOne({ where: { userId: user.id } });
    if (membership) return;
    await this.assertInvitedOrFail(normalizedEmail);
  }

  /** Throw 403 unless a pending non-expired invitation exists for this email. */
  private async assertInvitedOrFail(normalizedEmail: string): Promise<void> {
    const pending = await this.invites.findOne({
      where: { email: normalizedEmail, status: InvitationStatus.Pending },
    });
    if (!pending || pending.expiresAt.getTime() < Date.now()) {
      await this.audit.log({
        action: AuditAction.AuthLoginFailed,
        actorUserUuid: null,
        workspaceUuid: null,
        metadata: { email: normalizedEmail, reason: 'not-a-member' },
      });
      ExceptionUtility.forbidden(NOT_A_MEMBER_MESSAGE);
    }
  }

  /** Verify a Google ID token, enforce domain restriction, find-or-create user. */
  async loginWithGoogle(idToken: string): Promise<AuthResult> {
    const env = getEnv();
    if (!this.googleClient || !env.GOOGLE_CLIENT_ID) {
      ExceptionUtility.forbidden('Google sign-in is not configured');
    }

    let ticket;
    try {
      ticket = await this.googleClient.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
    } catch (err) {
      await this.audit.log({
        action: AuditAction.AuthLoginFailed,
        actorUserUuid: null,
        workspaceUuid: null,
        metadata: { reason: (err as Error).message },
      });
      throw err;
    }
    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      await this.audit.log({
        action: AuditAction.AuthLoginFailed,
        actorUserUuid: null,
        workspaceUuid: null,
        metadata: { reason: 'Invalid Google token' },
      });
      ExceptionUtility.forbidden('Invalid Google token');
    }

    const email = payload.email.toLowerCase();
    this.assertDomainAllowed(email);

    const existing = await this.findUserByEmail(email);
    if (!existing) {
      await this.assertInvitedOrFail(email);
    } else {
      await this.assertMemberOrInvited(existing as unknown as User, email);
    }

    const user = existing ?? (await this.createGoogleUser(payload));
    if (existing && payload.picture && existing.avatarUrl !== payload.picture) {
      await this.usersService.update(existing.uuid, { avatarUrl: payload.picture });
      existing.avatarUrl = payload.picture;
    }

    await this.applyLoginSideEffects(user as unknown as User);
    await this.audit.log({
      action: AuditAction.AuthLogin,
      actorUserUuid: user.uuid,
      workspaceUuid: null,
      metadata: { email: user.email },
    });
    return this.issueToken(user);
  }

  verify(token: string): JwtPayload {
    return verifyJwt(token, this.secret());
  }

  private async applyLoginSideEffects(user: User): Promise<void> {
    // Auto-accept pending invitations for this email — this is the bridge
    // from "invited" to "member" on first login.
    await this.invitations.autoAcceptPendingForUser(user);
  }

  private async findUserByEmail(email: string) {
    const list = await this.usersService.findAll({
      q: email,
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<UsersService['findAll']>[0]);
    return list.items.find((u) => u.email.toLowerCase() === email);
  }

  private async createGoogleUser(payload: {
    email?: string;
    given_name?: string;
    family_name?: string;
    picture?: string;
    sub: string;
  }) {
    const email = payload.email!.toLowerCase();
    return this.usersService.create({
      email,
      firstName: payload.given_name || email.split('@')[0],
      lastName: payload.family_name || '',
      avatarUrl: payload.picture || undefined,
    });
  }

  private issueToken(user: { uuid: string; email: string; firstName: string; lastName: string; avatarUrl?: string | null }): AuthResult {
    const token = signJwt(
      { sub: user.uuid, email: user.email },
      this.secret(),
    );
    return {
      token,
      user: {
        uuid: user.uuid,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  private secret(): string {
    const s = getEnv().AUTH_JWT_SECRET;
    if (!s) {
      // Env validator only enforces this when FEATURE_AUTH_ENABLED=true. If we
      // reach this code path with auth disabled and no secret set, fail closed
      // rather than fall back to a predictable default.
      throw new Error('AUTH_JWT_SECRET is not configured');
    }
    return s;
  }
}
