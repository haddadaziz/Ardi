import { Prisma } from '../generated/prisma/client.js';
import {
  darEndOf,
  dosePerHectare,
  findWorkProblem,
  laborCostOf,
  suitsTarget,
} from './task-rules.js';

const NOTHING = { categories: [], hasWater: false, darDays: null };

describe('Rules of the tasks', () => {
  it.each([
    ['SOWING', false, true],
    ['SOWING', true, false],
    ['FEEDING', true, true],
    ['CLEANING', false, false],
    ['OTHER', false, true],
    ['OTHER', true, true],
  ] as const)('%s on a herd (%s): %s', (type, isOnHerd, expected) => {
    expect(suitsTarget(type, isOnHerd)).toBe(expected);
  });

  it('accepts a treatment with its product and its interval, even of 0 day', () => {
    expect(
      findWorkProblem('PHYTO_TREATMENT', {
        ...NOTHING,
        categories: ['PHYTO', 'OTHER'],
        darDays: 0,
      }),
    ).toBeNull();
  });

  it.each([
    ['a treatment without interval', 'PHYTO_TREATMENT', 'darDays', {}],
    ['an interval elsewhere', 'WEEDING', 'darDays', { darDays: 3 }],
    [
      'a treatment without product',
      'PHYTO_TREATMENT',
      'inputs',
      { darDays: 3 },
    ],
    [
      'a phytosanitary product elsewhere',
      'WEEDING',
      'inputs',
      { categories: ['PHYTO'] },
    ],
    ['a vaccine', 'OTHER', 'inputs', { categories: ['VETERINARY'] }],
    ['water in a sowing', 'SOWING', 'waterVolumeM3', { hasWater: true }],
  ] as const)('refuses %s', (_, type, field, work) => {
    const problem = findWorkProblem(type, {
      ...NOTHING,
      ...work,
      categories: 'categories' in work ? [...work.categories] : [],
    });
    expect(problem?.field).toBe(field);
  });

  it('ends the interval after its days, across a month', () => {
    expect(darEndOf(new Date('2026-12-28'), 7)).toEqual(new Date('2027-01-04'));
    expect(darEndOf(new Date('2026-12-28'), 0)).toEqual(new Date('2026-12-28'));
  });

  it('divides the quantity by the area', () => {
    expect(dosePerHectare(new Prisma.Decimal(10), 3)?.toNumber()).toBe(3.333);
    expect(dosePerHectare(new Prisma.Decimal(0.001), 40)).toBeNull();
  });

  it('counts the labor to the centime', () => {
    const cost = laborCostOf(new Prisma.Decimal(2.5), new Prisma.Decimal(0.1));
    expect(cost.toNumber()).toBe(0.25);
    expect(laborCostOf(null, null).toNumber()).toBe(0);
  });
});
