import {
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import type { User } from '../../generated/prisma/client.js';
import type { AuthenticatedRequest } from '../guards/access-token.guard.js';

/**
 * The logged-in user, once their e-mail is confirmed. For what an address gives a right
 * to: anyone could sign up with the address of someone else.
 */
export const VerifiedUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): User => {
    const { user } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({
        code: 'EMAIL_NOT_VERIFIED',
        message: 'This account has to confirm its e-mail first',
      });
    }
    return user;
  },
);
