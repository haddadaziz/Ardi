import { createHash, randomBytes } from 'node:crypto';

/** Too long to be guessed: 256 random bits, written so that they fit in a link. */
export const newSecret = (): string => randomBytes(32).toString('base64url');

/** The database only keeps this. A random secret does not need the slow hash of a password. */
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
