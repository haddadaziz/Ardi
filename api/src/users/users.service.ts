import { ConflictException, Injectable } from '@nestjs/common';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { User } from '../generated/prisma/client.js';

type NewUser = Pick<User, 'fullName' | 'email' | 'passwordHash' | 'role'>;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  rename(id: string, fullName: string): Promise<User> {
    return this.prisma.user.update({ where: { id }, data: { fullName } });
  }

  /** The unique index decides: two sign-ups at the same time cannot both succeed. */
  async create(data: NewUser): Promise<User> {
    try {
      return await this.prisma.user.create({ data });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException({
          code: 'EMAIL_TAKEN',
          message: 'An account already uses this e-mail',
        });
      }
      throw error;
    }
  }
}
