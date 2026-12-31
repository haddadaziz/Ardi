import { Prisma } from '../generated/prisma/client.js';
import {
  type HerdLife,
  livestockTotalOf,
  liveWeightOf,
  unitCostOf,
} from './herd-profitability.js';

const amount = (value: number) => new Prisma.Decimal(value);
const day = (text: string) => new Date(text);
const SEASON = { from: day('2026-09-01'), to: day('2026-12-31') };
const entry = { herdId: 'h', date: day('2026-10-01') };

const totals = livestockTotalOf([
  { ...entry, purchase: amount(1000) },
  { ...entry, feed: amount(300.1), care: amount(50.2), labor: amount(100) },
  { ...entry, revenue: amount(2000.5) },
  { ...entry, revenue: amount(150), isEstimated: true },
  { ...entry, stocked: amount(49.5) },
  { ...entry, unpriced: 'LOT', isEstimated: true },
  { ...entry, unpriced: 'MOVEMENT' },
]);

const herd = (values: Partial<HerdLife>): HerdLife => ({
  id: 'h',
  species: 'SHEEP',
  movements: [],
  weighings: [],
  ...values,
});

const move = (
  type: HerdLife['movements'][number]['type'],
  date: string,
  quantity: number,
  animalId: string | null = null,
) => ({ type, date: day(date), quantity, animalId });

const weigh = (
  date: string,
  weightKg: number,
  animalId: string | null = null,
) => ({ date: day(date), weightKg, animalId });

it('takes every cost from the revenue, to the centime', () => {
  expect(totals).toEqual({
    revenue: 2200,
    estimatedRevenue: 150,
    stockedRevenue: 49.5,
    purchaseCost: 1000,
    feedCost: 300.1,
    careCost: 50.2,
    laborCost: 100,
    margin: 749.7,
    unpricedLots: 1,
    unpricedMovements: 1,
  });
});

describe('unitCostOf', () => {
  it('counts the hens in the cost of an egg, not the cows in that of a liter', () => {
    const eggs = { type: 'EGG', quantity: 1000 } as const;
    expect(unitCostOf(totals, herd({}), eggs, SEASON)).toEqual({
      product: 'EGG',
      quantity: 1000,
      costPerUnit: 1.45,
    });
    const milk = { type: 'MILK', quantity: 1000 } as const;
    expect(unitCostOf(totals, herd({}), milk, SEASON).costPerUnit).toBe(0.45);
  });

  it('counts the animals bought in the cost of a kilo, except in a breeding herd', () => {
    const sold = [move('SALE', '2026-10-10', 10)];
    const weighings = [weigh('2026-10-01', 50)];
    const costOf = (movements: HerdLife['movements']) =>
      unitCostOf(totals, herd({ movements, weighings }), undefined, SEASON)
        .costPerUnit;
    expect(costOf(sold)).toBe(2.901);
    expect(costOf([move('BIRTH', '2026-03-01', 10), ...sold])).toBe(0.901);
  });

  it('has no unit cost before anything is given or sold', () => {
    expect(unitCostOf(totals, herd({}), undefined, SEASON)).toEqual({
      product: 'MEAT',
      quantity: null,
      costPerUnit: null,
    });
    const eggs = { type: 'EGG', quantity: 0 } as const;
    expect(unitCostOf(totals, herd({}), eggs, SEASON).costPerUnit).toBeNull();
  });
});

describe('liveWeightOf', () => {
  it('weighs what is sold during the season, at the last weighing before', () => {
    const sheep = herd({
      movements: [
        move('INITIAL', '2025-01-01', 60),
        move('SALE', '2026-08-31', 9),
        move('SALE', '2026-10-10', 5),
        move('SLAUGHTER', '2026-12-31', 1),
        move('DEATH', '2026-10-12', 3),
      ],
      weighings: [
        weigh('2026-12-20', 40),
        weigh('2026-10-10', 36),
        weigh('2026-06-01', 20),
      ],
    });
    expect(liveWeightOf(sheep, SEASON)).toBe(5 * 36 + 40);
  });

  it('gives each animal its own weight, and nothing when one is missing', () => {
    const movements = [
      move('SALE', '2026-10-10', 1, 'a'),
      move('SALE', '2026-10-10', 1, 'b'),
    ];
    const weighings = [
      weigh('2026-10-01', 200, 'a'),
      weigh('2026-10-01', 150.5, 'b'),
    ];
    expect(liveWeightOf(herd({ movements, weighings }), SEASON)).toBe(350.5);
    expect(
      liveWeightOf(herd({ movements, weighings: [weighings[0]] }), SEASON),
    ).toBeNull();
  });

  it('counts the poultry still there, those sold on the last day once', () => {
    const broilers = herd({
      species: 'POULTRY',
      movements: [
        move('PURCHASE', '2026-11-20', 100),
        move('DEATH', '2026-11-25', 10),
        move('SALE', '2026-12-31', 40),
      ],
      weighings: [weigh('2026-12-30', 2)],
    });
    expect(liveWeightOf(broilers, SEASON)).toBe(180);
  });
});
