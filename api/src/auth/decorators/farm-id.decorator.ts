import {
  createParamDecorator,
  type ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../guards/access-token.guard.js';

/**
 * The farm of the logged-in user, to filter every business query. It never comes
 * from the request, so nobody can name the farm of someone else.
 */
export const FarmId = createParamDecorator(
  (_: unknown, context: ExecutionContext): string => {
    const { farmId } = context
      .switchToHttp()
      .getRequest<AuthenticatedRequest>().user;
    if (!farmId) {
      throw new ForbiddenException({
        code: 'NO_FARM',
        message: 'This account does not belong to a farm yet',
      });
    }
    return farmId;
  },
);
