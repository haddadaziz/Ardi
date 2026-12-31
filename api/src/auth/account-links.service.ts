import {
  GoneException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Environment } from '../config/environment.js';
import { isUniqueConstraintError } from '../database/errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type {
  AccountTokenPurpose,
  Prisma,
  User,
} from '../generated/prisma/client.js';
import { MailService } from '../mail/mail.service.js';
import { UsersService } from '../users/users.service.js';
import {
  passwordChangedMail,
  passwordResetMail,
  verificationMail,
} from './account-mails.js';
import { PasswordsService } from './passwords.service.js';
import { hashToken, newSecret } from './secrets.js';
import { TokensService } from './tokens.service.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Nobody receives more than one link of a kind in this delay. */
export const LINK_INTERVAL = MINUTE;

/** The paths are pages of the website. */
export const LINKS = {
  EMAIL_VERIFICATION: {
    path: '/confirmer-adresse',
    lifetime: 24 * HOUR,
    write: verificationMail,
  },
  PASSWORD_RESET: {
    path: '/nouveau-mot-de-passe',
    lifetime: HOUR,
    write: passwordResetMail,
  },
} as const;

/** The links sent by e-mail: they prove that the person reads this address. */
@Injectable()
export class AccountLinksService {
  private readonly logger = new Logger(AccountLinksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Environment, true>,
    private readonly mail: MailService,
    private readonly users: UsersService,
    private readonly passwords: PasswordsService,
    private readonly tokens: TokensService,
  ) {}

  /** False when a link has just been sent: that one still works. */
  async send(purpose: AccountTokenPurpose, user: User): Promise<boolean> {
    const { path, lifetime, write } = LINKS[purpose];
    const token = newSecret();
    const id = await this.store(user.id, purpose, token, lifetime);
    if (!id) return false;
    try {
      await this.mail.send({
        to: user.email,
        ...write(user.fullName, this.urlOf(path, token)),
      });
    } catch (error) {
      // It never arrived: the person can ask again without waiting.
      await this.prisma.accountToken.deleteMany({ where: { id } });
      throw error;
    }
    return true;
  }

  /** For an answer that does not depend on the e-mail service. */
  async trySend(purpose: AccountTokenPurpose, user: User): Promise<void> {
    try {
      await this.send(purpose, user);
    } catch (error) {
      this.logFailure(purpose, user.id, error);
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    try {
      const user = await this.users.findByEmail(email);
      if (user) await this.trySend('PASSWORD_RESET', user);
    } catch (error) {
      this.logger.error('Password reset request failed', error);
    }
  }

  async sendVerification(user: User): Promise<void> {
    if (user.emailVerifiedAt) return;
    try {
      await this.send('EMAIL_VERIFICATION', user);
    } catch (error) {
      this.logFailure('EMAIL_VERIFICATION', user.id, error);
      throw new ServiceUnavailableException({
        code: 'MAIL_UNAVAILABLE',
        message: 'The e-mail could not be sent',
      });
    }
  }

  async verifyEmail(token: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const id = await use(tx, 'EMAIL_VERIFICATION', token);
      await tx.user.update({
        where: { id },
        data: { emailVerifiedAt: new Date() },
      });
    });
  }

  /** The person has to log in again, on every device. */
  async resetPassword(token: string, password: string): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    const user = await this.prisma.$transaction(async (tx) => {
      const id = await use(tx, 'PASSWORD_RESET', token);
      const { emailVerifiedAt } = await tx.user.findUniqueOrThrow({
        where: { id },
      });
      await this.tokens.closeAll(id, tx);
      return tx.user.update({
        where: { id },
        // The link was opened from this address, so it is confirmed too.
        data: { passwordHash, emailVerifiedAt: emailVerifiedAt ?? new Date() },
      });
    });
    void this.warnOfChange(user);
  }

  /** The other devices have to log in again. False when the current password is wrong. */
  async changePassword(
    user: User,
    current: string,
    password: string,
  ): Promise<boolean> {
    if (!(await this.passwords.verify(current, user.passwordHash)))
      return false;
    const passwordHash = await this.passwords.hash(password);
    await this.prisma.$transaction(async (tx) => {
      await this.tokens.closeAll(user.id, tx);
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
    });
    void this.warnOfChange(user);
    return true;
  }

  private async warnOfChange({ id, email, fullName }: User): Promise<void> {
    const url = this.urlOf('/mot-de-passe-oublie');
    try {
      await this.mail.send({
        to: email,
        ...passwordChangedMail(fullName, url),
      });
    } catch (error) {
      this.logFailure('PASSWORD_CHANGED', id, error);
    }
  }

  /** The unique index decides: two requests at the same time send a single link. */
  private async store(
    userId: string,
    purpose: AccountTokenPurpose,
    token: string,
    lifetime: number,
  ): Promise<string | null> {
    const now = Date.now();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.accountToken.deleteMany({
          where: {
            userId,
            purpose,
            createdAt: { lte: new Date(now - LINK_INTERVAL) },
          },
        });
        const { id } = await tx.accountToken.create({
          data: {
            userId,
            purpose,
            tokenHash: hashToken(token),
            createdAt: new Date(now),
            expiresAt: new Date(now + lifetime),
          },
        });
        return id;
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) return null;
      throw error;
    }
  }

  private urlOf(path: string, token?: string): string {
    const url = new URL(path, this.config.get('SITE_URL', { infer: true }));
    if (token) url.searchParams.set('jeton', token);
    return url.href;
  }

  /** Never the address nor the link: whoever reads the logs could use it. */
  private logFailure(kind: string, userId: string, error: unknown): void {
    const reason =
      error instanceof Error && 'code' in error ? String(error.code) : 'error';
    this.logger.error(`E-mail ${kind} not sent, user ${userId}: ${reason}`);
  }
}

/** Returns the user of the link, which stops working at once. */
async function use(
  tx: Prisma.TransactionClient,
  purpose: AccountTokenPurpose,
  token: string,
): Promise<string> {
  const where = {
    tokenHash: hashToken(token),
    purpose,
    expiresAt: { gt: new Date() },
  };
  const stored = await tx.accountToken.findFirst({ where });
  // Counted, so that two clicks at the same time use it once.
  const { count } = await tx.accountToken.deleteMany({ where });
  if (!stored || count === 0) {
    throw new GoneException({
      code: 'LINK_EXPIRED',
      message: 'This link has expired or was already used',
    });
  }
  return stored.userId;
}
