import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from './access-token.guard.js';

/** Slows down whoever tries passwords on a session left open. */
@Injectable()
export class AccountThrottlerGuard extends ThrottlerGuard {
  protected override getTracker({ user }: AuthenticatedRequest) {
    return Promise.resolve(user.id);
  }
}
