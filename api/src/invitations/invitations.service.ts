import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  Farm,
  Invitation,
  Prisma,
  User,
} from '../generated/prisma/client.js';
import { UsersService } from '../users/users.service.js';

/** Long enough for someone who seldom opens Ardi, short enough to be forgotten. */
export const INVITATION_LIFETIME = 14 * 24 * 60 * 60_000;

/** The ones that can still be answered. */
const isOpen = () => ({
  status: 'PENDING' as const,
  expiresAt: { gt: new Date() },
});

/**
 * Invitations stay inside Ardi: no e-mail is sent. The invited person finds them
 * by logging in with the invited address, even if the account is created later.
 */
@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
  ) {}

  async create(
    farmId: string,
    inviterId: string,
    email: string,
  ): Promise<Invitation> {
    const invitee = await this.users.findByEmail(email);
    if (invitee?.farmId === farmId) {
      throw new ConflictException({
        code: 'ALREADY_MEMBER',
        message: 'This person is already in the team',
      });
    }
    // One answer for both cases: it does not tell who works on another farm.
    if (invitee && (invitee.role !== 'TECHNICIAN' || invitee.farmId)) {
      throw new ConflictException({
        code: 'INVITEE_UNAVAILABLE',
        message: 'This person cannot join the farm',
      });
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        // An expired one gives its place to the new one.
        await tx.invitation.deleteMany({
          where: { farmId, email, status: 'PENDING', expiresAt: { lte: now } },
        });
        const expiresAt = new Date(now.getTime() + INVITATION_LIFETIME);
        return tx.invitation.create({
          data: { farmId, inviterId, email, expiresAt },
        });
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException({
          code: 'ALREADY_INVITED',
          message: 'An invitation is already pending for this e-mail',
        });
      }
      throw error;
    }
  }

  findSent(farmId: string): Promise<Invitation[]> {
    return this.prisma.invitation.findMany({
      where: { farmId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Withdraws an invitation without an answer, for example after a typing mistake. */
  async cancel(farmId: string, id: string): Promise<void> {
    const { count } = await this.prisma.invitation.deleteMany({
      where: { id, farmId, status: 'PENDING' },
    });
    if (count === 0) throw invitationNotFound();
  }

  findReceived(
    email: string,
  ): Promise<(Invitation & { farm: Farm; inviter: User })[]> {
    return this.prisma.invitation.findMany({
      where: { email, ...isOpen() },
      include: { farm: true, inviter: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /** Joins the farm, and declines the other invitations: a user has a single farm. */
  async accept({ id: userId, email }: User, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const invitation = await tx.invitation.findFirst({
        where: { id, email, ...isOpen() },
      });
      if (!invitation) throw invitationNotFound();

      // Written first: it locks the user, so two farms joined at the same time wait
      // for each other and the second one is refused.
      const joined = await tx.user.updateMany({
        where: { id: userId, farmId: null },
        data: { farmId: invitation.farmId },
      });
      if (joined.count === 0) {
        throw new ConflictException({
          code: 'ALREADY_IN_A_FARM',
          message: 'This technician already belongs to a farm',
        });
      }
      await this.answer(tx, email, id, 'ACCEPTED');
      await tx.invitation.updateMany({
        where: { email, status: 'PENDING' },
        data: { status: 'REJECTED', respondedAt: new Date() },
      });
    });
  }

  async reject({ email }: User, id: string): Promise<void> {
    await this.answer(this.prisma, email, id, 'REJECTED');
  }

  /** Only the person invited can answer, and only once. */
  private async answer(
    client: Prisma.TransactionClient,
    email: string,
    id: string,
    status: 'ACCEPTED' | 'REJECTED',
  ): Promise<void> {
    const { count } = await client.invitation.updateMany({
      where: { id, email, ...isOpen() },
      data: { status, respondedAt: new Date() },
    });
    if (count === 0) throw invitationNotFound();
  }
}

/** Also the answer for the invitation of someone else: its existence is not revealed. */
function invitationNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'INVITATION_NOT_FOUND',
    message: 'This invitation is not pending anymore',
  });
}
