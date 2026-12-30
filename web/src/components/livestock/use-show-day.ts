import { useFormatter } from "next-intl";

/** "2026-12-30" in the language of the page, whatever the time zone of the browser. */
export function useShowDay() {
  const format = useFormatter();
  return (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });
}
