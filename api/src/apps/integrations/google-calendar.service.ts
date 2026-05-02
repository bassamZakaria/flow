import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { google, calendar_v3 } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { UserGoogleIntegration } from '@/data-service/entities/hr/user-google-integration.entity';
import { getEnv } from '@/environments';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes

export interface CreateEventInput {
  userId: number;
  summary: string;
  description?: string;
  startDate: string;
  endDate: string;
}

@Injectable()
export class GoogleCalendarService {
  private readonly logger = new Logger(GoogleCalendarService.name);

  constructor(
    @InjectRepository(UserGoogleIntegration)
    private readonly integrationRepo: Repository<UserGoogleIntegration>,
  ) {}

  async getIntegration(userId: number): Promise<UserGoogleIntegration | null> {
    return this.integrationRepo.findOne({ where: { userId } });
  }

  buildOAuthClient(): OAuth2Client {
    const env = getEnv();
    const redirectUri = env.GOOGLE_CALENDAR_REDIRECT_URI;
    if (!redirectUri) {
      throw new Error('GOOGLE_CALENDAR_REDIRECT_URI must be configured');
    }
    return new google.auth.OAuth2(
      env.GOOGLE_CLIENT_ID,
      env.GOOGLE_CLIENT_SECRET,
      redirectUri,
    );
  }

  buildAuthUrl(userUuid: string): string {
    const client = this.buildOAuthClient();
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/calendar.events'],
      state: this.signState(userUuid),
    });
  }

  /**
   * Sign the OAuth state with HMAC-SHA256 + a random nonce + 10-minute expiry.
   * Layout: `${userUuid}.${expiresAt}.${nonce}.${hex(hmac)}`. Verified on the
   * callback so an attacker can't drive a victim's userUuid through OAuth and
   * link their own Google account to that user record.
   */
  signState(userUuid: string): string {
    const expiresAt = Date.now() + STATE_TTL_MS;
    const nonce = randomBytes(16).toString('hex');
    const body = `${userUuid}.${expiresAt}.${nonce}`;
    const sig = createHmac('sha256', this.stateSecret()).update(body).digest('hex');
    return `${body}.${sig}`;
  }

  /** Validates and returns the userUuid embedded in `state`, or null if invalid. */
  verifyState(state: string): string | null {
    const parts = state.split('.');
    if (parts.length !== 4) return null;
    const [userUuid, expiresAtRaw, nonce, sigHex] = parts;
    const expiresAt = Number(expiresAtRaw);
    if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) return null;
    const body = `${userUuid}.${expiresAtRaw}.${nonce}`;
    const expected = createHmac('sha256', this.stateSecret()).update(body).digest();
    let provided: Buffer;
    try {
      provided = Buffer.from(sigHex, 'hex');
    } catch {
      return null;
    }
    if (provided.length !== expected.length) return null;
    if (!timingSafeEqual(provided, expected)) return null;
    return userUuid;
  }

  private stateSecret(): string {
    const env = getEnv();
    if (!env.OAUTH_STATE_SECRET) {
      throw new Error('OAUTH_STATE_SECRET is not configured');
    }
    return env.OAUTH_STATE_SECRET;
  }

  async exchangeCode(code: string): Promise<{
    refreshToken: string;
    scope?: string;
    expiresAt?: Date;
    accountEmail?: string;
  }> {
    const client = this.buildOAuthClient();
    const { tokens } = await client.getToken(code);
    if (!tokens.refresh_token) {
      throw new Error('No refresh token returned. Re-consent is required (prompt=consent).');
    }

    let accountEmail: string | undefined;
    if (tokens.id_token) {
      try {
        const ticket = await client.verifyIdToken({
          idToken: tokens.id_token,
          audience: getEnv().GOOGLE_CLIENT_ID,
        });
        const payload = ticket.getPayload();
        if (payload?.email_verified === true) {
          accountEmail = payload.email;
        }
      } catch (err) {
        this.logger.warn(`id_token verification failed: ${(err as Error).message}`);
      }
    }

    return {
      refreshToken: tokens.refresh_token,
      scope: tokens.scope ?? undefined,
      expiresAt: tokens.expiry_date ? new Date(tokens.expiry_date) : undefined,
      accountEmail,
    };
  }

  async saveIntegration(
    userId: number,
    tokens: { refreshToken: string; scope?: string; expiresAt?: Date; accountEmail?: string },
  ): Promise<UserGoogleIntegration> {
    const existing = await this.integrationRepo.findOne({ where: { userId } });
    if (existing) {
      existing.refreshToken = tokens.refreshToken;
      existing.scope = tokens.scope ?? existing.scope;
      existing.expiresAt = tokens.expiresAt ?? existing.expiresAt;
      existing.accountEmail = tokens.accountEmail ?? existing.accountEmail;
      return this.integrationRepo.save(existing);
    }
    const rec = this.integrationRepo.create({
      userId,
      refreshToken: tokens.refreshToken,
      scope: tokens.scope ?? null,
      expiresAt: tokens.expiresAt ?? null,
      accountEmail: tokens.accountEmail ?? null,
    });
    return this.integrationRepo.save(rec);
  }

  async disconnect(userId: number): Promise<void> {
    await this.integrationRepo.delete({ userId });
  }

  private calendarClient(refreshToken: string): calendar_v3.Calendar {
    const client = this.buildOAuthClient();
    client.setCredentials({ refresh_token: refreshToken });
    return google.calendar({ version: 'v3', auth: client });
  }

  /**
   * All-day events use inclusive start.date and EXCLUSIVE end.date per
   * Google Calendar API spec, so we add one day to endDate.
   */
  async createAllDayEvent(input: CreateEventInput): Promise<string | null> {
    const integration = await this.getIntegration(input.userId);
    if (!integration) {
      this.logger.warn(`No Google integration for user ${input.userId}`);
      return null;
    }
    const cal = this.calendarClient(integration.refreshToken);
    const endExclusive = addDays(input.endDate, 1);
    const res = await cal.events.insert({
      calendarId: 'primary',
      requestBody: {
        summary: input.summary,
        description: input.description,
        start: { date: input.startDate },
        end: { date: endExclusive },
        transparency: 'transparent',
      },
    });
    return res.data.id ?? null;
  }

  async deleteEvent(userId: number, eventId: string): Promise<void> {
    const integration = await this.getIntegration(userId);
    if (!integration) return;
    const cal = this.calendarClient(integration.refreshToken);
    try {
      await cal.events.delete({ calendarId: 'primary', eventId });
    } catch (err) {
      const msg = (err as Error).message || '';
      if (!msg.includes('410') && !msg.includes('404')) throw err;
    }
  }
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
