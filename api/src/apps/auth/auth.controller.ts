import { Body, Controller, Get, Post, UnauthorizedException, UseGuards, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { JwtAuthGuard, Public } from './jwt-auth.guard';
import { EmailField, StringField } from '@/common/decorators/field.decorators';
import { Request } from 'express';
import { JwtPayload } from './jwt.util';
import { UsersService } from '../users/users.service';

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
  ) {}

  @Public()
  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.authService.loginByEmail(dto.email);
  }

  @Public()
  @Post('google')
  googleLogin(@Body() dto: GoogleLoginDto) {
    return this.authService.loginWithGoogle(dto.idToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: Request & { user?: JwtPayload }) {
    if (!req.user?.sub) throw new UnauthorizedException();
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
}
