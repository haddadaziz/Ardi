import { canTrack, headcountOf, isPossible } from './headcount.js';

const move = (
  type: Parameters<typeof headcountOf>[0][number]['type'],
  quantity: number,
  day = '2026-11-01',
) => ({ type, quantity, date: new Date(day) });

describe('headcountOf', () => {
  it('adds what arrives and takes away what leaves', () => {
    expect(headcountOf([])).toBe(0);
    expect(
      headcountOf([
        move('INITIAL', 20),
        move('BIRTH', 5),
        move('PURCHASE', 3),
        move('TRANSFER_IN', 2),
        move('SALE', 4),
        move('DEATH', 1),
        move('SLAUGHTER', 2),
        move('TRANSFER_OUT', 6),
      ]),
    ).toBe(17);
  });
});

describe('isPossible', () => {
  it('refuses to take out more animals than there were on that day', () => {
    const later = move('PURCHASE', 50, '2026-11-20');
    expect(isPossible([move('INITIAL', 10), later])).toBe(true);
    expect(
      isPossible([
        later,
        move('SALE', 11, '2026-11-10'),
        move('INITIAL', 10, '2026-11-01'),
      ]),
    ).toBe(false);
  });

  it('does not care about the order inside a day', () => {
    expect(isPossible([move('DEATH', 2), move('INITIAL', 10)])).toBe(true);
  });
});

describe('canTrack', () => {
  it.each([
    ['CATTLE', true, false],
    ['CAMEL', true, false],
    ['SHEEP', true, true],
    ['GOAT', true, true],
    ['POULTRY', false, true],
  ] as const)('%s', (species, individual, batch) => {
    expect(canTrack(species, 'INDIVIDUAL')).toBe(individual);
    expect(canTrack(species, 'BATCH')).toBe(batch);
  });
});
