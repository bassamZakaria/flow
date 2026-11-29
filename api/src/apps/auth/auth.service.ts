import { Injectable } from '@nestjs/common';
import { OAuth2Client } from 'google-auth-library';
import { UsersService } from '../users/users.service';
import { InvitationsService } from '../invitations/invitations.service';
import { signJwt, verifyJwt, JwtPayload } from './jwt.util';
import { getEnv } from '@/environments';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { User } from '@/data-service/entities/user/user.entity';
import { AuditService } from '@/apps/audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { DEMO_USERS } from '@/database/seeder/demo-data';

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
    private readonly audit: AuditService,
  ) {
    const env = getEnv();
    if (env.GOOGLE_CLIENT_ID) {
      this.googleClient = new OAuth2Client(env.GOOGLE_CLIENT_ID);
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

    if (payload.email_verified !== true) {
      await this.audit.log({
        action: AuditAction.AuthLoginFailed,
        actorUserUuid: null,
        workspaceUuid: null,
        metadata: { email: payload.email, reason: 'email-not-verified' },
      });
      ExceptionUtility.forbidden('Google reports this email is not verified');
    }

    const email = payload.email.toLowerCase();
    this.assertDomainAllowed(email);

    const existing = await this.findUserByEmail(email);
    let user;
    if (existing && existing.invitedAt) {
      user = await this.usersService.claimInvitedStub(existing.uuid, {
        firstName: payload.given_name || email.split('@')[0],
        lastName: payload.family_name || '',
        avatarUrl: payload.picture ?? null,
      });
    } else {
      user = existing ?? (await this.createGoogleUser(payload));
      if (existing && payload.picture && existing.avatarUrl !== payload.picture) {
        await this.usersService.update(existing.uuid, { avatarUrl: payload.picture });
        existing.avatarUrl = payload.picture;
      }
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

  providers(): { google: boolean; demo: boolean } {
    const env = getEnv();
    return { google: !!env.GOOGLE_CLIENT_ID, demo: env.AUTH_DEMO_LOGIN };
  }

  async loginAsDemoUser(email: string): Promise<AuthResult> {
    if (!getEnv().AUTH_DEMO_LOGIN) ExceptionUtility.notFound('Demo login');
    if (!DEMO_USERS.some((u) => u.email === email.trim().toLowerCase())) {
      ExceptionUtility.forbidden('Demo login only works for the seeded demo accounts');
    }
    const user = await this.findUserByEmail(email);
    if (!user || !user.isActive || user.invitedAt) {
      ExceptionUtility.forbidden('No active account with that email');
    }
    await this.audit.log({
      action: AuditAction.AuthDemoLogin,
      actorUserUuid: user.uuid,
      workspaceUuid: null,
      metadata: { email: user.email },
    });
    return this.issueToken(user);
  }

  verify(token: string): JwtPayload {
    return verifyJwt(token, this.secret());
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

  private async applyLoginSideEffects(user: User): Promise<void> {
    // Auto-accept pending invitations for this email — this is the bridge
    // from "invited" to "member" on first login.
    await this.invitations.autoAcceptPendingForUser(user);
  }

  private async findUserByEmail(email: string) {
    return this.usersService.findByEmail(email.toLowerCase());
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
    const token = signJwt({ sub: user.uuid, email: user.email }, this.secret());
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
    return getEnv().AUTH_JWT_SECRET;
  }
}
