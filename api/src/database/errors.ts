import { Prisma } from '../generated/prisma/client.js';

const UNIQUE_CONSTRAINT_FAILED = 'P2002';

/** True when a unique index refused the write. */
export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_CONSTRAINT_FAILED
  );
}
