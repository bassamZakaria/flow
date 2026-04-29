import { Body, Controller, Delete, Get, HttpCode, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { GoogleCalendarService } from './google-calendar.service';
import { JwtAuthGuard, Public } from '../auth/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { StringField, UUIDField } from '@/common/decorators/field.decorators';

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
  @Get('callback')
  async callback(@Query('code') code: string, @Query('state') state: string, @Res() res: Response) {
    if (!code || !state) {
      return res.redirect('/profile?google_calendar=error');
    }
    const userUuid = this.svc.verifyState(state);
    if (!userUuid) {
      return res.redirect('/profile?google_calendar=error&message=invalid_state');
    }
    try {
      const user = await this.usersService.findByUuid(userUuid);
      const tokens = await this.svc.exchangeCode(code);
      await this.svc.saveIntegration(user.id, tokens);
      return res.redirect('/profile?google_calendar=connected');
    } catch (err) {
      return res.redirect(`/profile?google_calendar=error&message=${encodeURIComponent((err as Error).message)}`);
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
