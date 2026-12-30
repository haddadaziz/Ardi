import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { normalizeEmail } from '../../common/validation/normalize.js';

/**
 * Slows down password guessing. Attempts are counted per e-mail and not per
 * address, because every request of the website comes from the same server.
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  protected override getTracker(request: Request): Promise<string> {
    // Guards run before validation: the body can hold anything.
    const email = (request.body as { email?: unknown } | undefined)?.email;
    return Promise.resolve(
      typeof email === 'string' ? normalizeEmail(email) : '',
    );
  }
}
