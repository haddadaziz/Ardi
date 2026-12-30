import { isSowingDate, seasonOf } from './season.js';

describe('season', () => {
  it.each([
    ['2026-11-15', '2026-2027'],
    ['2026-09-01', '2026-2027'],
    ['2027-03-10', '2026-2027'],
    ['2027-08-31', '2026-2027'],
  ])('puts a sowing of %s in %s', (date, season) => {
    expect(seasonOf(date)).toBe(season);
  });

  it.each(['1987-02-01', '2026-11-15'])('accepts %s', (date) => {
    expect(isSowingDate(date)).toBe(true);
  });

  it.each(['2026-02-30', '15/11/2026', '1899-12-31', '2999-01-01', ''])(
    'refuses "%s"',
    (date) => {
      expect(isSowingDate(date)).toBe(false);
    },
  );
});
