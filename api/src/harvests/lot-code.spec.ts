import { drawLotCode, readLotCode } from './lot-code.js';

describe('Code of a lot', () => {
  it('is easy to read and never the same', () => {
    const codes = Array.from({ length: 1000 }, drawLotCode);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) {
      expect(code).toMatch(/^ARDI-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    }
  });

  it('is read in small letters too, and refused when it cannot exist', () => {
    expect(readLotCode(' ardi-7k4m-9qxt ')).toBe('ARDI-7K4M-9QXT');
    for (const text of ['', '\0', 'ARDI-', "ARDI'--", '../lots']) {
      expect(readLotCode(text)).toBeNull();
    }
  });
});
