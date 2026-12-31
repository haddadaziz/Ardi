import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { User } from '../generated/prisma/client.js';
import { UserDto } from '../users/user.dto.js';
import { UsersService } from '../users/users.service.js';
import { AccountLinksService } from './account-links.service.js';
import type { LoginDto, RegisterDto } from './dto/credentials.dto.js';
import type { SessionDto } from './dto/session.dto.js';
import { PasswordsService } from './passwords.service.js';
import { TokensService } from './tokens.service.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly passwords: PasswordsService,
    private readonly tokens: TokensService,
    private readonly links: AccountLinksService,
  ) {}

  async register(dto: RegisterDto): Promise<SessionDto> {
    const { password, ...account } = dto;
    const passwordHash = await this.passwords.hash(password);
    const user = await this.users.create({ ...account, passwordHash });
    // Not awaited: an account does not depend on the e-mail service. The person can
    // ask for another link.
    void this.links.trySend('EMAIL_VERIFICATION', user);
    return this.openSession(user);
  }

  async login({ email, password }: LoginDto): Promise<SessionDto> {
    const user = await this.users.findByEmail(email);
    const matches = await this.passwords.verify(password, user?.passwordHash);
    if (!user || !matches) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Wrong e-mail or password',
      });
    }
    await this.tokens.deleteExpired(user.id);
    return this.openSession(user);
  }

  private async openSession(user: User): Promise<SessionDto> {
    return {
      ...(await this.tokens.issue(user.id)),
      user: UserDto.from(user),
    };
  }
}
