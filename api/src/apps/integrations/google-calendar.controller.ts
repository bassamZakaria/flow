import { Body, Controller, Delete, Get, HttpCode, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { GoogleCalendarService } from './google-calendar.service';
import { JwtAuthGuard, Public } from '../auth/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { StringField, UUIDField } from '@/common/decorators/field.decorators';
import { getEnv } from '@/environments';

function calendarRedirect(status: 'connected' | 'error', code?: string): string {
  const env = getEnv();
  const base = (env.WEB_APP_URL || '').replace(/\/$/, '');
  const params = new URLSearchParams({ google_calendar: status });
  if (code) params.set('code', code);
  return `${base}/profile?${params.toString()}`;
}

class ConnectInitDto {
  @UUIDField()
  userUuid!: string;
}

class ConnectCompleteDto {
  @UUIDField()
  userUuid!: string;

  @StringField()
  code!: string;
}

@ApiTags('integrations')
@Controller('integrations/google-calendar')
export class GoogleCalendarController {
  constructor(
    private readonly svc: GoogleCalendarService,
    private readonly usersService: UsersService,
  ) {}

  @Get('status')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async status(@Query('userUuid') userUuid: string) {
    const user = await this.usersService.findByUuid(userUuid);
    const integration = await this.svc.getIntegration(user.id);
    return {
      connected: !!integration,
      accountEmail: integration?.accountEmail ?? null,
      scope: integration?.scope ?? null,
    };
  }

  @Post('connect/init')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async initConnect(@Body() dto: ConnectInitDto) {
    await this.usersService.findByUuid(dto.userUuid);
    const url = this.svc.buildAuthUrl(dto.userUuid);
    return { authUrl: url };
  }

  @Public()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @Get('callback')
  async callback(@Query('code') code: string, @Query('state') state: string, @Res() res: Response) {
    if (!code || !state) {
      return res.redirect(calendarRedirect('error', 'missing_params'));
    }
    const userUuid = this.svc.verifyState(state);
    if (!userUuid) {
      return res.redirect(calendarRedirect('error', 'invalid_state'));
    }
    try {
      const user = await this.usersService.findByUuid(userUuid);
      const tokens = await this.svc.exchangeCode(code);
      await this.svc.saveIntegration(user.id, tokens);
      return res.redirect(calendarRedirect('connected'));
    } catch {
      // Map any underlying failure to a coarse code — never echo err.message
      // back into the redirect URL (info disclosure of OAuth/network internals).
      return res.redirect(calendarRedirect('error', 'exchange_failed'));
    }
  }

  @Post('connect/complete')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async complete(@Body() dto: ConnectCompleteDto) {
    const user = await this.usersService.findByUuid(dto.userUuid);
    const tokens = await this.svc.exchangeCode(dto.code);
    await this.svc.saveIntegration(user.id, tokens);
    return { connected: true, accountEmail: tokens.accountEmail };
  }

  @Delete()
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @HttpCode(204)
  async disconnect(@Query('userUuid') userUuid: string) {
    const user = await this.usersService.findByUuid(userUuid);
    await this.svc.disconnect(user.id);
    return null;
  }
}
