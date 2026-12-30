import { Prisma } from '../generated/prisma/client.js';

const UNIQUE_CONSTRAINT_FAILED = 'P2002';
const FOREIGN_KEY_FAILED = 'P2003';

/** True when a unique index refused the write. */
export function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_CONSTRAINT_FAILED
  );
}

/** True when other rows still point to the row to delete. */
export function isForeignKeyError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === FOREIGN_KEY_FAILED
  );
}
