import { useFormatter, useTranslations } from "next-intl";
import type { WeatherAlert } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";

/** What an alert is and when, in words. */
export function useAlertText() {
  const t = useTranslations("Weather");
  const format = useFormatter();
  const showDay = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  const showWhen = ({ from, to }: Pick<WeatherAlert, "from" | "to">) => {
    if (from !== to)
      return t("fromTo", { from: showDay(from), to: showDay(to) });
    return from === todayInMorocco()
      ? t("today").toLocaleLowerCase()
      : t("onDay", { day: showDay(from) });
  };
  return { showDay, showWhen };
}
