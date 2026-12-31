import { invalidField } from '../common/errors/refusals.js';

/** The website sends about 200 kB. The database has the same limit. */
export const MAX_PHOTO_SIZE = 1024 * 1024;

const JPEG_START = Buffer.from([0xff, 0xd8, 0xff]);

/** Read from its first bytes: the type that a request announces proves nothing. */
export function requireJpeg(body: unknown): Buffer<ArrayBuffer> {
  if (
    !Buffer.isBuffer(body) ||
    !body.subarray(0, JPEG_START.length).equals(JPEG_START)
  ) {
    throw invalidField('photo', 'isJpeg', 'The photo must be a JPEG picture');
  }
  return body as Buffer<ArrayBuffer>;
}
