import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { google, calendar_v3 } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import { UserGoogleIntegration } from '@/data-service/entities/hr/user-google-integration.entity';
import { getEnv } from '@/environments';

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
    return new google.auth.OAuth2(
      env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET,
      process.env.GOOGLE_CALENDAR_REDIRECT_URI ||
        `${process.env.APP_URL ?? 'http://localhost:4000'}/api/v1/auth/google/calendar/callback`,
    );
  }

  buildAuthUrl(state: string): string {
    const client = this.buildOAuthClient();
    return client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/calendar.events'],
      state,
    });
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
      const payload = JSON.parse(
        Buffer.from(tokens.id_token.split('.')[1], 'base64').toString('utf8'),
      ) as { email?: string };
      accountEmail = payload.email;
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
