const DAY = 86_400_000;

/** What a herd gave on a day, by an animal of those that could give it. */
export type DailyYield = {
  date: Date;
  quantity: number;
  /** Animals milked, or hens present. */
  animalCount: number;
};

export type AverageYield = {
  /** By day written down: a forgotten day does not lower it. */
  quantityPerDay: number;
  /** Liters for an animal milked, or eggs for a hen: 0.9 is a laying rate of 90 %. */
  perAnimal: number;
};

export const perAnimal = ({
  quantity,
  animalCount,
}: Pick<DailyYield, 'quantity' | 'animalCount'>): number | null =>
  animalCount > 0 ? round(quantity / animalCount, 3) : null;

/** Of the seven days that end on the given one. Null without any day written down. */
export function weekAverage(
  days: DailyYield[],
  end: Date,
): AverageYield | null {
  const week = days.filter(({ date }) => date <= end && +date > +end - 7 * DAY);
  if (week.length === 0) return null;
  const sum = (key: 'quantity' | 'animalCount') =>
    week.reduce((total, day) => total + day[key], 0);
  return {
    quantityPerDay: round(sum('quantity') / week.length, 1),
    perAnimal:
      perAnimal({
        quantity: sum('quantity'),
        animalCount: sum('animalCount'),
      }) ?? 0,
  };
}

export const previousWeekEnd = (end: Date): Date => new Date(+end - 7 * DAY);

const round = (value: number, decimals: number): number =>
  Number(value.toFixed(decimals));
