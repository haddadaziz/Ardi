import { Prisma } from '../generated/prisma/client.js';
import { levelOf, statusOf, totalOf } from './stock-level.js';

const decimal = (value: number) => new Prisma.Decimal(value);
const move = (type: 'IN' | 'OUT', quantity: number, unitCost = 0) => ({
  type,
  quantity: decimal(quantity),
  unitCost: decimal(unitCost),
});
const read = (movements: ReturnType<typeof move>[]) => {
  const { quantity, unitCost } = levelOf(movements);
  return [quantity.toNumber(), unitCost.toNumber()];
};

describe('levelOf', () => {
  it('is empty without movements', () => {
    expect(read([])).toEqual([0, 0]);
  });

  it('averages the prices by their quantities', () => {
    expect(read([move('IN', 100, 4), move('IN', 50, 7)])).toEqual([150, 5]);
  });

  it('keeps the price when stock goes out', () => {
    expect(read([move('IN', 100, 4), move('OUT', 40, 4)])).toEqual([60, 4]);
  });

  it('only averages with what is left', () => {
    const movements = [move('IN', 100, 4), move('OUT', 100, 4)];
    expect(read([...movements, move('IN', 10, 6)])).toEqual([10, 6]);
  });

  it('does not lose thousandths as binary numbers do', () => {
    expect(read([move('IN', 0.1, 1), move('IN', 0.2, 1)])).toEqual([0.3, 1]);
  });

  it('rounds a price that does not end to four decimals', () => {
    expect(read([move('IN', 1, 1), move('IN', 2, 2)])).toEqual([3, 1.6667]);
  });
});

it('totalOf rounds to the centime', () => {
  const level = { quantity: decimal(3), unitCost: decimal(1.6667) };
  expect(totalOf(level).toNumber()).toBe(5);
});

describe('statusOf', () => {
  it.each([
    [0, 0, 'OUT'],
    [0, 10, 'OUT'],
    [9.999, 10, 'LOW'],
    [10, 10, 'OK'],
    [1, 0, 'OK'],
  ])('%d in stock with a threshold of %d is %s', (quantity, limit, status) => {
    expect(
      statusOf({
        quantityInStock: decimal(quantity),
        lowStockThreshold: decimal(limit),
      }),
    ).toBe(status);
  });
});
