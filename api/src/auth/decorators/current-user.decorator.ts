import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { User } from '../../generated/prisma/client.js';
import type { AuthenticatedRequest } from '../guards/access-token.guard.js';

/** The logged-in user, as stored in the database at the time of the request. */
export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): User =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
