import { Injectable } from '@nestjs/common';
import { UsersService } from '../users/users.service';
import { signJwt, verifyJwt, JwtPayload } from './jwt.util';
import { ExceptionUtility } from '@/common/utilities/exception.utility';
import { getEnv } from '@/environments';

@Injectable()
export class AuthService {
  constructor(private readonly usersService: UsersService) {}

  /** Look up or create user by email, issue a JWT. No password for MVP. */
  async loginByEmail(email: string): Promise<{ token: string; user: { uuid: string; email: string; firstName: string; lastName: string } }> {
    // Try find-or-fetch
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

    const token = signJwt(
      { sub: user!.uuid, email: user!.email },
      this.secret(),
    );
    return {
      token,
      user: {
        uuid: user!.uuid,
        email: user!.email,
        firstName: user!.firstName,
        lastName: user!.lastName,
      },
    };
  }

  verify(token: string): JwtPayload {
    return verifyJwt(token, this.secret());
  }

  private secret(): string {
    return process.env.AUTH_JWT_SECRET || `flowpilot-dev-secret-${getEnv().NODE_ENV}`;
  }
}
