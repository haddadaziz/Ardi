"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { useWeather } from "@/components/map/map-context";
import { urgentAlerts } from "@/lib/weather";
import { SkyIcon } from "./weather-icon";

/** The sky above the farm, in sight from every page, with the number of alerts. */
export function WeatherChip() {
  const t = useTranslations("Weather");
  const isOpen = usePathname() === "/meteo";
  return (
    <Link
      href="/meteo"
      aria-current={isOpen ? "page" : undefined}
      className="relative flex h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line bg-ground px-3 font-semibold tabular-nums transition-colors duration-200 hover:bg-surface aria-[current=page]:border-lime"
    >
      <Suspense fallback={<Unknown label={t("open")} />}>
        <Sky />
      </Suspense>
    </Link>
  );
}

function Unknown({ label }: { label: string }) {
  return (
    <>
      <SkyIcon code={2} className="size-5" />
      <span className="sr-only">{label}</span>
    </>
  );
}

function Sky() {
  const t = useTranslations("Weather");
  const weather = useWeather();
  if (!weather || weather.farm === null) return <Unknown label={t("open")} />;
  const { weatherCode, isDay, temperature } =
    weather.forecasts[weather.farm].current;
  const count = urgentAlerts(weather).length;
  const degrees = t("degrees", { value: temperature });
  return (
    <>
      <SkyIcon code={weatherCode} isNight={!isDay} className="size-5" />
      <span aria-hidden="true">{degrees}</span>
      <span className="sr-only">
        {t("chip", { temperature: degrees, count })}
      </span>
      {count > 0 && (
        <span
          aria-hidden="true"
          className="absolute -end-1 -top-1 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-alert px-1 text-[0.6875rem] leading-none font-bold text-ground ring-2 ring-ground"
        >
          {count}
        </span>
      )}
    </>
  );
}
