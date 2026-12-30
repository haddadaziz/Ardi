"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { useWeather } from "@/components/map/map-context";
import { urgentAlerts } from "@/lib/weather";
import { toneOf } from "./alert-card";
import { useAlertText } from "./use-alert-text";
import { AlertIcon } from "./weather-icon";

/** The first alert, above the list of the parcels. Nothing on calm days. */
export const NextAlert = () => (
  <Suspense>
    <Banner />
  </Suspense>
);

function Banner() {
  const t = useTranslations("Weather");
  const { showWhen } = useAlertText();
  const weather = useWeather();
  const [alert, ...others] = weather ? urgentAlerts(weather) : [];
  if (!alert) return null;
  return (
    <Link
      href="/meteo"
      data-soil={toneOf(alert)}
      className="weather-alert mx-5 flex shrink-0 animate-reveal items-center gap-3 rounded-2xl border px-4 py-2.5"
    >
      <AlertIcon type={alert.type} className="size-5 text-(--soil)" />
      <span>
        <span className="block font-semibold">
          {t(`types.${alert.type}`)} {showWhen(alert)}
        </span>
        <span className="block text-sm underline underline-offset-4">
          {others.length > 0 ? t("more", { count: others.length }) : t("see")}
        </span>
      </span>
    </Link>
  );
}
