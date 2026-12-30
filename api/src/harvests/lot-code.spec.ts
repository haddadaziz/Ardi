import { drawLotCode } from './lot-code.js';

describe('Code of a lot', () => {
  it('is easy to read and never the same', () => {
    const codes = Array.from({ length: 1000 }, drawLotCode);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code).toMatch(/^ARDI-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    }
  });
});
