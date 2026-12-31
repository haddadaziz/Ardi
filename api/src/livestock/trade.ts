import { invalidField } from '../common/errors/refusals.js';

/** The movements for which money changes hands. */
const TRADES = ['PURCHASE', 'SALE', 'SLAUGHTER'];

/** The database refuses it too. */
export function requireTrade(type: string, amount?: number | null): void {
  if (amount == null || TRADES.includes(type)) return;
  throw invalidField(
    'amount',
    'suitsType',
    'Only a purchase, a sale or a slaughter has a price',
  );
}

/** The same price for each animal. The first ones take the centimes that are left. */
export function shareAmount(
  amount: number | null | undefined,
  animals: number,
): (number | null)[] {
  if (amount == null) return Array<null>(animals).fill(null);
  const cents = Math.round(amount * 100);
  const share = Math.floor(cents / animals);
  const left = cents - share * animals;
  return Array.from(
    { length: animals },
    (_, index) => (share + (index < left ? 1 : 0)) / 100,
  );
}
