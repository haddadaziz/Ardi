import { ConflictException, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { Prisma, type User } from '../generated/prisma/client.js';

type NewUser = Pick<User, 'fullName' | 'email' | 'passwordHash' | 'role'>;

const UNIQUE_CONSTRAINT_FAILED = 'P2002';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  /** The unique index decides: two sign-ups at the same time cannot both succeed. */
  async create(data: NewUser): Promise<User> {
    try {
      return await this.prisma.user.create({ data });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === UNIQUE_CONSTRAINT_FAILED
      ) {
        throw new ConflictException({
          code: 'EMAIL_TAKEN',
          message: 'An account already uses this e-mail',
        });
      }
      throw error;
    }
  }
}
