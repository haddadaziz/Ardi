import { Prisma } from '../generated/prisma/client.js';
import { daysLeft, fedUntil } from './feeding.js';
import { expectedBirthOf, gestationDaysOf } from './gestation.js';
import { dailyGain, feedConversion } from './growth.js';
import { perAnimal, previousWeekEnd, weekAverage } from './yield.js';

const day = (date: string) => new Date(`2026-12-${date}`);
const kg = (value: number) => new Prisma.Decimal(value);

describe('Feeding', () => {
  it('counts the days that a distribution covers', () => {
    expect(fedUntil([])).toBeNull();
    expect(
      fedUntil([
        { date: day('10'), durationDays: 7 },
        { date: day('12'), durationDays: null },
      ]),
    ).toEqual(day('16'));
  });

  it('shares the stock between the herds that eat it', () => {
    expect(daysLeft(kg(100), [kg(12), kg(8.5)])).toBe(4);
    expect(daysLeft(kg(0), [kg(12)])).toBe(0);
    expect(daysLeft(kg(100), [])).toBeNull();
  });
});

describe('Gestation', () => {
  it.each([
    ['CATTLE', '2027-10-10'],
    ['CAMEL', '2028-01-20'],
    ['SHEEP', '2027-05-30'],
    ['GOAT', '2027-05-30'],
  ] as const)('%s', (species, expected) => {
    expect(expectedBirthOf(species, new Date('2026-12-31'))).toEqual(
      new Date(expected),
    );
  });

  it('does not follow the hens', () => {
    expect(gestationDaysOf('POULTRY')).toBeNull();
  });
});

describe('Growth', () => {
  it('gives the grams gained each day, or lost', () => {
    const first = { date: day('01'), weightKg: 30 };
    expect(dailyGain(first, undefined)).toBeNull();
    expect(dailyGain({ date: day('11'), weightKg: 32.5 }, first)).toBe(250);
    expect(dailyGain({ date: day('11'), weightKg: 29 }, first)).toBe(-100);
  });

  const weighings = [
    { date: day('21'), weightKg: 2 },
    { date: day('01'), weightKg: 1 },
  ];

  it('divides the feed by the kilos gained', () => {
    const given = [
      // Five of these ten days come before the first weighing.
      { date: new Date('2026-11-26'), durationDays: 10, quantityKg: 100 },
      { date: day('06'), durationDays: 15, quantityKg: 130 },
      // Given on the day of the last weighing: for the days that follow.
      { date: day('21'), durationDays: 3, quantityKg: 60 },
    ];
    expect(feedConversion(weighings, given, 100)).toEqual({
      from: day('01'),
      to: day('21'),
      feedKg: 180,
      ratio: 1.8,
    });
  });

  it('says nothing when it cannot be known', () => {
    const feed = { date: day('02'), durationDays: 5, quantityKg: 50 };
    expect(feedConversion(weighings, [], 100)).toBeNull();
    expect(feedConversion(weighings.slice(1), [feed], 100)).toBeNull();
    expect(
      feedConversion(weighings, [feed, { ...feed, quantityKg: null }], 100),
    ).toBeNull();
    const lost = [weighings[1], { date: day('21'), weightKg: 0.9 }];
    expect(feedConversion(lost, [feed], 100)).toBeNull();
  });
});

describe('Yield', () => {
  it('divides by the animals that could give', () => {
    expect(perAnimal({ quantity: 450, animalCount: 500 })).toBe(0.9);
    expect(perAnimal({ quantity: 0, animalCount: 0 })).toBeNull();
  });

  it('averages a week without lowering it for a forgotten day', () => {
    const days = [
      { date: day('14'), quantity: 90, animalCount: 100 },
      { date: day('08'), quantity: 80, animalCount: 100 },
      { date: day('07'), quantity: 10, animalCount: 100 },
    ];
    expect(weekAverage(days, day('14'))).toEqual({
      quantityPerDay: 85,
      perAnimal: 0.85,
    });
    expect(weekAverage(days, previousWeekEnd(day('14')))).toEqual({
      quantityPerDay: 10,
      perAnimal: 0.1,
    });
    expect(weekAverage([], day('14'))).toBeNull();
  });
});
