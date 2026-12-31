const DAY = 86_400_000;

/** A farm lives on the time of Morocco: "2026-12-30". */
export const todayInMorocco = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Casablanca" });

export const daysBetween = (from: string, to: string) =>
  (Date.parse(to) - Date.parse(from)) / DAY;

export const addDays = (day: string, count: number) =>
  new Date(Date.parse(day) + count * DAY).toISOString().slice(0, 10);
