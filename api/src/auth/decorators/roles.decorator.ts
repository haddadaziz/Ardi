import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from '../../common/errors/error-response.dto.js';
import type { UserRole } from '../../generated/prisma/client.js';

export const ROLES = 'roles';

/** Limits a route, or a whole controller, to some roles. */
export const Roles = (...roles: [UserRole, ...UserRole[]]) =>
  applyDecorators(
    SetMetadata(ROLES, roles),
    ApiForbiddenResponse({
      type: ErrorResponseDto,
      description: `Réservé aux rôles : ${roles.join(', ')}`,
    }),
  );
