import { randomInt } from 'node:crypto';

/** Without 0, O, 1, I and L, which look alike on a printed label. */
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const GROUP = 4;

const drawGroup = () =>
  Array.from({ length: GROUP }, () => LETTERS[randomInt(LETTERS.length)]).join(
    '',
  );

/**
 * Such as ARDI-7K4M-9QXT. Drawn at random, so that a buyer who has one code cannot
 * guess the others. The database refuses the same code twice.
 */
export const drawLotCode = (): string => `ARDI-${drawGroup()}-${drawGroup()}`;

/** What someone typed or scanned, or null when no lot can have this code. */
export function readLotCode(text: string): string | null {
  const code = text.trim().toUpperCase();
  return /^[A-Z0-9]+(-[A-Z0-9]+)*$/.test(code) ? code : null;
}
