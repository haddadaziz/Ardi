import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.js';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  Farm,
  Invitation,
  Prisma,
  User,
} from '../generated/prisma/client.js';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import { invitationMail } from './invitation-mail.js';

/** Long enough for someone who seldom opens Ardi, short enough to be forgotten. */
export const INVITATION_LIFETIME = 14 * 24 * 60 * 60_000;
/** Nobody receives the same invitation more often. */
export const MAIL_INTERVAL = 10 * 60_000;

/** The ones that can still be answered. */
const isOpen = () => ({
  status: 'PENDING' as const,
  expiresAt: { gt: new Date() },
});

/**
 * The invited person finds the invitation by logging in with the invited address, even
 * if the account is created later. The e-mail only shows them the way: without it, the
 * invitation works all the same.
 */
@Injectable()
export class InvitationsService {
  private readonly logger = new Logger(InvitationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  async create(
    farmId: string,
    inviter: User,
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

    const invitation = await this.store(farmId, inviter.id, email);
    // An unknown sender would write to anyone in the name of Ardi.
    if (!inviter.emailVerifiedAt) return invitation;
    try {
      return await this.write(invitation, inviter);
    } catch (error) {
      this.logFailure(invitation, error);
      return invitation;
    }
  }

  /** Does nothing when an e-mail has just been sent: that one is on its way. */
  async sendAgain(farmId: string, inviter: User, id: string): Promise<void> {
    const invitation = await this.prisma.invitation.findFirst({
      where: { id, farmId, ...isOpen() },
    });
    if (!invitation) throw invitationNotFound();
    try {
      await this.write(invitation, inviter);
    } catch (error) {
      this.logFailure(invitation, error);
      throw new ServiceUnavailableException({
        code: 'MAIL_UNAVAILABLE',
        message: 'The e-mail could not be sent',
      });
    }
  }

  private async write(
    invitation: Invitation,
    inviter: User,
  ): Promise<Invitation> {
    const { id, farmId, email } = invitation;
    const mailedAt = new Date();
    // Written first: two requests at the same time send a single e-mail.
    const { count } = await this.prisma.invitation.updateMany({
      where: {
        id,
        OR: [
          { mailedAt: null },
          { mailedAt: { lte: new Date(mailedAt.getTime() - MAIL_INTERVAL) } },
        ],
      },
      data: { mailedAt },
    });
    if (count === 0) return invitation;
    try {
      const farm = await this.prisma.farm.findUniqueOrThrow({
        where: { id: farmId },
      });
      const hasAccount = Boolean(await this.users.findByEmail(email));
      const names = { inviter: inviter.fullName, farm: farm.name };
      await this.mail.send({
        to: email,
        ...invitationMail(names, hasAccount, this.urlFor(email, hasAccount)),
      });
    } catch (error) {
      // It never arrived: the manager can ask again without waiting.
      await this.prisma.invitation.updateMany({
        where: { id },
        data: { mailedAt: invitation.mailedAt },
      });
      throw error;
    }
    return { ...invitation, mailedAt };
  }

  private urlFor(email: string, hasAccount: boolean): string {
    const site = this.config.get('SITE_URL', { infer: true });
    if (hasAccount) return new URL('/connexion', site).href;
    const url = new URL('/inscription', site);
    url.searchParams.set('email', email);
    return url.href;
  }

  /** Never the address: the logs are not a list of people. */
  private logFailure({ id }: Invitation, error: unknown): void {
    const reason =
      error instanceof Error && 'code' in error ? String(error.code) : 'error';
    this.logger.error(`E-mail of invitation ${id} not sent: ${reason}`);
  }

  private async store(
    farmId: string,
    inviterId: string,
    email: string,
  ): Promise<Invitation> {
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
