import { Body, Controller, Get, Post, UseGuards, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { JwtAuthGuard, Public } from './jwt-auth.guard';
import { SkipWorkspaceScope } from './workspace-scope.guard';
import { EmailField, StringField } from '@/common/decorators/field.decorators';
import { Request } from 'express';
import { JwtPayload } from './jwt.util';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';
import { AuditAction } from '@/common/enums/audit-action.enum';
import { ExceptionUtility } from '@/common/utilities/exception.utility';

class LoginDto {
  @EmailField()
  email!: string;
}

class GoogleLoginDto {
  @StringField()
  idToken!: string;
}

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly auditService: AuditService,
  ) {}

  @Public()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.loginByEmail(dto.email);
  }

  @Public()
  @Throttle({ auth: { limit: 10, ttl: 60_000 } })
  @Post('google')
  googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.loginWithGoogle(dto.idToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: Request & { user?: JwtPayload }) {
    if (!req.user?.sub) ExceptionUtility.unauthorized();
    const user = await this.usersService.findByUuid(req.user.sub);
    return {
      user: {
        uuid: user.uuid,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        avatarUrl: user.avatarUrl,
      },
    };
  }

  @Post('logout')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @SkipWorkspaceScope()
  async logout(@Req() req: Request & { user?: JwtPayload }) {
    await this.auditService.log({
      action: AuditAction.AuthLogout,
      actorUserUuid: req.user?.sub ?? null,
      metadata: {},
    });
    return { ok: true };
  }
}
