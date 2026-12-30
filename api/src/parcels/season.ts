const FIRST_YEAR = 1900;
/** A crop year goes from September to August. */
const FIRST_MONTH = 9;

/** A farm lives on the time of Morocco, wherever the server runs. */
export const today = () =>
  new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });

/** A real day that has already come, such as the end of a crop. */
export const isPastDay = (value: string) =>
  isSowingDate(value) && value <= today();

/** A real day, from an old orchard to a task planned within a year. */
export function isSowingDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // "2026-02-30" gives another day, or none.
  if (Number.isNaN(date.getTime()) || toDay(date) !== value) return false;
  const latest = new Date();
  latest.setUTCFullYear(latest.getUTCFullYear() + 1);
  return date.getUTCFullYear() >= FIRST_YEAR && date <= latest;
}

/** Name of the crop year of a sowing, such as "2026-2027". */
export function seasonOf(sowingDate: string): string {
  const [year, month] = sowingDate.split('-').map(Number);
  const start = month >= FIRST_MONTH ? year : year - 1;
  return `${start}-${start + 1}`;
}

export const toDay = (date: Date) => date.toISOString().slice(0, 10);
