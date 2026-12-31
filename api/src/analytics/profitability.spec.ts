import { Prisma } from '../generated/prisma/client.js';
import {
  byCrop,
  byParcel,
  costPerHarvestedKg,
  type Entry,
  type Planting,
  seasonsOf,
  totalOf,
} from './profitability.js';

const amount = (value: number) => new Prisma.Decimal(value);

const plant = (
  id: string,
  code: string,
  sown: string,
  ended: string | null = null,
  isPerennial = false,
): Planting => ({
  id,
  sowingDate: new Date(sown),
  endDate: ended ? new Date(ended) : null,
  crop: { code, isPerennial },
});

const work = (
  planting: Planting | null,
  day: string,
  inputs: number,
  labor = 0,
  parcelId = 'north',
): Entry => ({
  parcelId,
  planting,
  date: new Date(day),
  inputs: amount(inputs),
  labor: amount(labor),
});

const lot = (
  planting: Planting,
  day: string,
  quantityKg: number,
  value: number | null,
  isEstimated = false,
  stocked = 0,
  parcelId = 'north',
): Entry => ({
  parcelId,
  planting,
  date: new Date(day),
  harvest: {
    lotId: `${planting.id} ${day}`,
    quantityKg: amount(quantityKg),
    sale: value === null ? null : amount(value),
    isEstimated,
    stocked: amount(stocked),
  },
});

const seasonsAt = (entries: Entry[], day = '2026-12-30') => [
  ...seasonsOf(entries, day).values(),
];

describe('seasonsOf', () => {
  it('counts a crop sown in summer in the year of its last harvest', () => {
    const tomato = plant('t', 'TOMATO', '2026-07-20');
    const entries = [
      work(tomato, '2026-07-20', 100),
      lot(tomato, '2026-08-30', 50, 200),
      lot(tomato, '2026-10-02', 50, 200),
    ];
    expect(seasonsAt(entries)).toEqual(Array(3).fill('2026-2027'));
    // Still true once the year is over.
    expect(seasonsAt(entries, '2028-01-01')).toEqual(
      Array(3).fill('2026-2027'),
    );
  });

  it('keeps a crop without harvest in the current year, then in the one it ended', () => {
    const wheat = plant('w', 'SOFT_WHEAT', '2025-11-15');
    expect(seasonsAt([work(wheat, '2025-11-15', 100)])).toEqual(['2026-2027']);
    const lost = plant('w', 'SOFT_WHEAT', '2025-11-15', '2026-03-01');
    expect(seasonsAt([work(lost, '2025-11-15', 100)])).toEqual(['2025-2026']);
  });

  it.each([
    ['an orchard', plant('o', 'OLIVE', '2009-02-15', null, true)],
    ['alfalfa', plant('a', 'ALFALFA', '2024-03-01')],
  ])('counts each day of %s in its own year', (_, planting) => {
    expect(
      seasonsAt([
        work(planting, '2025-08-31', 100),
        work(planting, '2025-09-01', 100),
        lot(planting, '2026-11-20', 500, 4000),
      ]),
    ).toEqual(['2024-2025', '2025-2026', '2026-2027']);
  });

  it('counts the works on a bare parcel on their day', () => {
    expect(seasonsAt([work(null, '2026-08-20', 0, 300)])).toEqual([
      '2025-2026',
    ]);
  });
});

describe('totals', () => {
  const tomato = plant('t', 'TOMATO', '2026-08-27');
  const bean = plant('b', 'FABA_BEAN', '2026-11-05');
  const entries = [
    work(tomato, '2026-09-01', 150.35, 50),
    lot(tomato, '2026-11-20', 300, 900),
    lot(tomato, '2026-12-20', 100, 350.5, true),
    lot(tomato, '2026-12-22', 100, null),
    work(bean, '2026-11-05', 980, 200, 'south'),
  ];

  it('takes the costs from the revenue, to the centime', () => {
    expect(totalOf(entries.slice(0, 4))).toEqual({
      revenue: 1250.5,
      estimatedRevenue: 350.5,
      stockedRevenue: 0,
      inputCost: 150.35,
      laborCost: 50,
      margin: 1050.15,
      harvestedKg: 500,
      costPerKg: 0.4,
      waterM3: 0,
      unpricedLots: 1,
    });
  });

  it('adds what is kept for the herds to what is sold', () => {
    expect(
      totalOf([
        lot(bean, '2026-12-20', 100, 300, true, 120.5),
        lot(bean, '2026-12-21', 100, null, true, 80),
      ]),
    ).toMatchObject({
      revenue: 500.5,
      estimatedRevenue: 300,
      stockedRevenue: 200.5,
      unpricedLots: 1,
    });
  });

  it('has no cost per kilo before a harvest', () => {
    expect(totalOf([entries[4]])).toMatchObject({
      margin: -1180,
      costPerKg: null,
    });
    expect(costPerHarvestedKg([entries[4]])).toBeNull();
  });

  it('leaves the crops to come out of the cost per kilo of the farm', () => {
    expect(totalOf(entries).costPerKg).toBe(2.76);
    expect(costPerHarvestedKg(entries)).toBe(0.4);
  });

  it('compares the parcels and the crops, the best margin first', () => {
    const bare = work(null, '2026-10-01', 0, 60);
    expect(byParcel([bare, ...entries])).toMatchObject([
      { parcelId: 'north', cropCodes: ['TOMATO'], margin: 990.15 },
      { parcelId: 'south', cropCodes: ['FABA_BEAN'], margin: -1180 },
    ]);
    expect(byCrop([bare, ...entries])).toMatchObject([
      { cropCode: 'TOMATO', parcelIds: ['north'], margin: 1050.15 },
      { cropCode: null, parcelIds: ['north'], margin: -60 },
      { cropCode: 'FABA_BEAN', parcelIds: ['south'], margin: -1180 },
    ]);
  });
});
