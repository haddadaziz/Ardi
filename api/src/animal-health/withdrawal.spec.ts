import { findMortality } from './mortality.js';
import {
  type BatchTransfer,
  type Care,
  caresOfBatch,
  isWithheld,
  withdrawalEndOf,
} from './withdrawal.js';

const day = (date: string) => new Date(`2026-12-${date}`);

const care = (id: string, herdId: string, treatedOn: string): Care => ({
  id,
  title: id,
  herdId,
  treatedOn: day(treatedOn),
  meatEndDate: day('28'),
  milkEndDate: null,
  eggEndDate: day(treatedOn),
  animalIds: [],
});

const transfer = (
  id: string,
  from: string,
  to: string,
  date: string,
): BatchTransfer => ({ id, from, to, date: day(date) });

describe('Withdrawal period', () => {
  it('starts after the last dose', () => {
    expect(withdrawalEndOf(day('01'), 1, 7)).toEqual(day('08'));
    expect(withdrawalEndOf(day('01'), 5, 7)).toEqual(day('12'));
  });

  it('forbids nothing when the label gives 0 day', () => {
    expect(withdrawalEndOf(day('01'), 5, 0)).toEqual(day('01'));
    expect(isWithheld(care('A', 'hens', '10'), 'EGG', day('10'))).toBe(false);
  });

  it('runs from the treatment to the day before its end', () => {
    const one = care('A', 'hens', '10');
    const isMeatWithheld = (date: string) => isWithheld(one, 'MEAT', day(date));
    expect(['09', '10', '27', '28'].map(isMeatWithheld)).toEqual([
      false,
      true,
      true,
      false,
    ]);
    expect(isWithheld(one, 'MILK', day('12'))).toBe(false);
  });

  it('follows a batch that joins another one, but not the other way', () => {
    const cares = [care('A', 'one', '10'), care('B', 'one', '20')];
    const transfers = [
      transfer('t1', 'one', 'two', '15'),
      transfer('t2', 'two', 'three', '16'),
      transfer('t3', 'three', 'one', '16'),
    ];
    const idsOf = (herdId: string, date: string) =>
      caresOfBatch(herdId, day(date), cares, transfers).map(({ id }) => id);
    expect(idsOf('two', '14')).toEqual([]);
    expect(idsOf('two', '25')).toEqual(['A']);
    expect(idsOf('three', '25')).toEqual(['A']);
    expect(idsOf('one', '25')).toEqual(['A', 'B']);
  });
});

describe('Mortality', () => {
  const deaths = (date: string, quantity: number) => ({
    type: 'DEATH' as const,
    date: day(date),
    quantity,
  });

  it('is abnormal above 3 % in a week for poultry', () => {
    expect(
      findMortality('POULTRY', 388, [deaths('30', 12)], day('30')),
    ).toBeNull();
    expect(
      findMortality('POULTRY', 387, [deaths('30', 13)], day('30')),
    ).toEqual({
      deaths: 13,
      rate: 13 / 400,
    });
  });

  it('is abnormal sooner for the other animals', () => {
    const [two, three] = [2, 3].map((dead) => [deaths('30', dead)]);
    expect(findMortality('SHEEP', 198, two, day('30'))).toBeNull();
    expect(findMortality('SHEEP', 197, three, day('30'))).toEqual({
      deaths: 3,
      rate: 3 / 200,
    });
    expect(findMortality('POULTRY', 197, three, day('30'))).toBeNull();
  });

  it('forgets the deaths of the week before', () => {
    expect(
      findMortality('POULTRY', 300, [deaths('24', 50)], day('30')),
    ).not.toBeNull();
    expect(
      findMortality('POULTRY', 300, [deaths('23', 50)], day('30')),
    ).toBeNull();
  });

  it('does not worry about a single death in a small herd', () => {
    expect(findMortality('CATTLE', 9, [deaths('30', 1)], day('30'))).toBeNull();
  });

  it('counts the animals sold during the week among those present', () => {
    const sale = { type: 'SALE' as const, date: day('29'), quantity: 300 };
    expect(
      findMortality('POULTRY', 97, [deaths('28', 3), sale], day('30')),
    ).toBeNull();
  });
});
