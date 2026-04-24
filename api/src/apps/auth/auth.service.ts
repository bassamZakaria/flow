import { Injectable, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OAuth2Client } from 'google-auth-library';
import { UsersService } from '../users/users.service';
import { InvitationsService } from '../invitations/invitations.service';
import { signJwt, verifyJwt, JwtPayload } from './jwt.util';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { getEnv } from '@/environments';
import { Workspace } from '@/data-service/entities/workspace/workspace.entity';
import { WorkspaceMember } from '@/data-service/entities/workspace/workspace-member.entity';
import { User } from '@/data-service/entities/user/user.entity';
import { WorkspaceRole } from '@/common/enums/domain.enums';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';

export interface AuthResult {
  token: string;
  user: { uuid: string; email: string; firstName: string; lastName: string; avatarUrl?: string | null };
}

@Injectable()
export class AuthService {
  private googleClient: OAuth2Client | null = null;

  constructor(
    private readonly usersService: UsersService,
    private readonly invitations: InvitationsService,
    @InjectRepository(Workspace) private readonly workspaces: Repository<Workspace>,
    @InjectRepository(WorkspaceMember) private readonly members: Repository<WorkspaceMember>,
    private readonly audit: AuditService,
  ) {
    const env = getEnv();
    if (env.GOOGLE_CLIENT_ID) {
      this.googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);
    }
  }

  /** Look up or create user by email, issue a JWT. No password for MVP. */
  async loginByEmail(email: string): Promise<AuthResult> {
    const list = await this.usersService.findAll({
      q: email,
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<UsersService['findAll']>[0]);
    const user = list.items.find((u) => u.email.toLowerCase() === email.toLowerCase());

    if (!user) {
      ExceptionUtility.notFound('User', email);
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

  /** Verify a Google ID token, enforce domain restriction, find-or-create user. */
  async loginWithGoogle(idToken: string): Promise<AuthResult> {
    const env = getEnv();
    if (!this.googleClient || !env.GOOGLE_CLIENT_ID) {
      throw new ForbiddenException('Google sign-in is not configured');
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
      throw new ForbiddenException('Invalid Google token');
    }

    if (env.AUTH_ALLOWED_DOMAIN) {
      const domain = payload.email.split('@')[1]?.toLowerCase();
      const allowed = env.AUTH_ALLOWED_DOMAIN.split(',').map((d) => d.trim().toLowerCase());
      if (!allowed.includes(domain)) {
        throw new ForbiddenException(`Email domain @${domain} is not allowed. Only ${env.AUTH_ALLOWED_DOMAIN} can sign in.`);
      }
    }

    const user = await this.findOrCreateGoogleUser(payload);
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
    // Auto-accept pending invitations for this email
    await this.invitations.autoAcceptPendingForUser(user);

    // @acme.test auto-admit as Viewer into workspaces that opt in
    if (user.email.toLowerCase().endsWith('@acme.test')) {
      const workspaces = await this.workspaces.find({ where: { autoAdmitAcmeDomain: true } });
      for (const ws of workspaces) {
        const existing = await this.members.findOne({ where: { workspaceId: ws.id, userId: user.id } });
        if (existing) continue;
        await this.members.save(
          this.members.create({
            workspaceId: ws.id,
            userId: user.id,
            role: WorkspaceRole.Viewer,
          }),
        );
        await this.audit.log({
          action: AuditAction.MemberAutoAdmitted,
          workspaceUuid: ws.uuid,
          actorUserUuid: user.uuid,
          resourceType: 'Member',
          resourceUuid: user.uuid,
          metadata: { role: WorkspaceRole.Viewer, reason: '@acme' },
        });
      }
    }
  }

  private async findOrCreateGoogleUser(payload: {
    email?: string;
    given_name?: string;
    family_name?: string;
    picture?: string;
    sub: string;
  }) {
    const email = payload.email!.toLowerCase();
    const list = await this.usersService.findAll({
      q: email,
      page: 1,
      pageSize: 10,
      skip: 0,
      take: 10,
    } as Parameters<UsersService['findAll']>[0]);
    const existing = list.items.find((u) => u.email.toLowerCase() === email);

    if (existing) {
      if (payload.picture && existing.avatarUrl !== payload.picture) {
        await this.usersService.update(existing.uuid, { avatarUrl: payload.picture });
        existing.avatarUrl = payload.picture;
      }
      return existing;
    }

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
    return process.env.AUTH_JWT_SECRET || `flow-dev-secret-${getEnv().NODE_ENV}`;
  }
}
