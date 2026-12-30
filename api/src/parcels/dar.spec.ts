import { isBlocking } from './dar.js';

const treatment = (completedAt: string, darEndDate: string) => ({
  completedAt: new Date(completedAt),
  darEndDate: new Date(darEndDate),
});

describe('Pre-harvest interval (DAR)', () => {
  it.each([
    ['the day before the treatment', '2026-12-19', false],
    ['the day of the treatment', '2026-12-20', true],
    ['the last day of the interval', '2026-12-26', true],
    ['the day it ends', '2026-12-27', false],
  ])('%s: %s', (_, day, expected) => {
    expect(
      isBlocking(treatment('2026-12-20', '2026-12-27'), new Date(day)),
    ).toBe(expected);
  });

  it('blocks nothing with an interval of 0 day, nor before the treatment is done', () => {
    const day = new Date('2026-12-20');
    expect(isBlocking(treatment('2026-12-20', '2026-12-20'), day)).toBe(false);
    expect(isBlocking({ completedAt: null, darEndDate: null }, day)).toBe(
      false,
    );
  });
});
