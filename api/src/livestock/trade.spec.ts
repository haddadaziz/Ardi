import { shareAmount } from './trade.js';

describe('shareAmount', () => {
  it('gives each animal its part, to the centime', () => {
    expect(shareAmount(1000, 3)).toEqual([333.34, 333.33, 333.33]);
    expect(shareAmount(0.02, 3)).toEqual([0.01, 0.01, 0]);
    expect(shareAmount(9500, 1)).toEqual([9500]);
  });

  it('keeps a free animal apart from an unknown price', () => {
    expect(shareAmount(0, 2)).toEqual([0, 0]);
    expect(shareAmount(null, 2)).toEqual([null, null]);
    expect(shareAmount(undefined, 1)).toEqual([null]);
  });
});
