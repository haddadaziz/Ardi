import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { Tokens } from './dto/session.dto.js';
import { hashToken, newSecret } from './secrets.js';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const ACCESS_TOKEN_LIFETIME = 15 * MINUTE;
export const REFRESH_TOKEN_LIFETIME = 30 * DAY;
/**
 * Two pages opened together, or an answer lost by a weak mobile network, send the
 * same refresh token twice. Within this delay it is not considered stolen.
 */
export const REUSE_TOLERANCE = MINUTE;

/**
 * Short access tokens (JWT), and refresh tokens that are replaced at each use.
 * Only the SHA-256 of a refresh token is stored. It is random and long, so it does
 * not need the slow hash of a password.
 *
 * In the database, revokedAt marks a token already used. A token closed by a
 * logout or after a theft also gets expiresAt set to that moment.
 */
@Injectable()
export class TokensService {
  private readonly logger = new Logger(TokensService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async issue(userId: string): Promise<Tokens> {
    const now = Date.now();
    const accessTokenExpiresAt = new Date(now + ACCESS_TOKEN_LIFETIME);
    const refreshTokenExpiresAt = new Date(now + REFRESH_TOKEN_LIFETIME);
    const refreshToken = newSecret();

    const accessToken = await this.jwt.signAsync(
      {},
      { subject: userId, expiresIn: ACCESS_TOKEN_LIFETIME / 1000 },
    );
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        lastSeenAt: new Date(now),
        refreshTokens: {
          create: {
            tokenHash: hashToken(refreshToken),
            expiresAt: refreshTokenExpiresAt,
          },
        },
      },
    });
    return {
      accessToken,
      accessTokenExpiresAt,
      refreshToken,
      refreshTokenExpiresAt,
    };
  }

  /** The id of the user, or null when the token is invalid or expired. */
  async verifyAccessToken(token: string): Promise<string | null> {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub: string }>(token);
      return sub;
    } catch {
      return null;
    }
  }

  /** Exchanges a refresh token for new tokens. */
  async rotate(refreshToken: string): Promise<Tokens> {
    const now = new Date();
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });
    if (!stored || stored.expiresAt <= now) throw invalidRefreshToken();

    const usedAt = stored.revokedAt?.getTime();
    if (usedAt && now.getTime() - usedAt > REUSE_TOLERANCE) {
      this.logger.warn(`Refresh token used again, user ${stored.userId}`);
      await this.closeAll(stored.userId);
      throw invalidRefreshToken();
    }

    await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return this.issue(stored.userId);
  }

  /** Closes one session. An unknown token is ignored: the user is already logged out. */
  async close(refreshToken: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });
    if (!stored) return;

    const now = new Date();
    await this.prisma.refreshToken.updateMany({
      where: {
        userId: stored.userId,
        OR: [
          { id: stored.id },
          // The token it replaced may still be within the tolerance.
          { revokedAt: { gt: new Date(now.getTime() - REUSE_TOLERANCE) } },
        ],
      },
      data: { revokedAt: now, expiresAt: now },
    });
  }

  async deleteExpired(userId: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { userId, expiresAt: { lte: new Date() } },
    });
  }

  /** An access token already given still works until it expires. */
  async closeAll(
    userId: string,
    client: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    const now = new Date();
    await client.refreshToken.updateMany({
      where: { userId, expiresAt: { gt: now } },
      data: { revokedAt: now, expiresAt: now },
    });
  }
}

function invalidRefreshToken(): UnauthorizedException {
  return new UnauthorizedException({
    code: 'INVALID_REFRESH_TOKEN',
    message: 'The session has ended, log in again',
  });
}
