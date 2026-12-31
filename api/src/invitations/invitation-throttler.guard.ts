import {
  applyDecorators,
  HttpException,
  HttpStatus,
  Injectable,
  UseGuards,
} from '@nestjs/common';
import { hours, Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../auth/guards/access-token.guard.js';

/** Far more than a team needs in a day, and too few to send unwanted messages. */
export const MAX_INVITATIONS = 20;

@Injectable()
class InvitationThrottlerGuard extends ThrottlerGuard {
  protected override getTracker({ user }: AuthenticatedRequest) {
    return Promise.resolve(user.id);
  }

  protected override throwThrottlingException(): Promise<void> {
    throw new HttpException(
      {
        code: 'TOO_MANY_INVITATIONS',
        message: 'Too many invitations were sent in the last hour',
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}

/** Each invitation writes to an address that the manager chose: they are counted. */
export const LimitInvitations = () =>
  applyDecorators(
    UseGuards(InvitationThrottlerGuard),
    Throttle({ default: { limit: MAX_INVITATIONS, ttl: hours(1) } }),
  );
