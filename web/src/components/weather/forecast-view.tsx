"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { CSSProperties } from "react";
import type { Forecast } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";
import { skyOf } from "@/lib/weather";
import { SkyIcon } from "./weather-icon";

export function CurrentSky({ current }: Pick<Forecast, "current">) {
  const t = useTranslations("Weather");
  const { weatherCode, isDay, temperature, wind, humidity } = current;
  return (
    <div className="flex items-center gap-4">
      <SkyIcon code={weatherCode} isNight={!isDay} className="size-12" />
      <p className="text-5xl font-semibold tracking-tight tabular-nums rtl:tracking-normal">
        {t("degrees", { value: temperature })}
      </p>
      <p className="text-sm text-pretty text-muted">
        {t("now", { sky: t(`skies.${skyOf(weatherCode)}`), wind, humidity })}
      </p>
    </div>
  );
}

/** The days share one scale, so that a hot day stands out. */
export function ForecastDays({ days }: Pick<Forecast, "days">) {
  const t = useTranslations("Weather");
  const format = useFormatter();
  const today = todayInMorocco();
  const coldest = Math.min(...days.map(({ min }) => min));
  const width = Math.max(1, Math.max(...days.map(({ max }) => max)) - coldest);

  return (
    <section>
      <h2 className="text-sm text-muted">{t("days")}</h2>
      <ul className="divide-y divide-line">
        {days.map(({ date, weatherCode, min, max, rain }) => (
          <li
            key={date}
            className="grid min-h-10 grid-cols-[5.75rem_1.5rem_3.5rem_1fr] items-center gap-2 text-sm"
          >
            <span className="font-semibold">
              {date === today
                ? t("today")
                : format.dateTime(new Date(`${date}T00:00:00Z`), {
                    weekday: "short",
                    day: "numeric",
                    timeZone: "UTC",
                  })}
            </span>
            <span>
              <SkyIcon code={weatherCode} className="size-5" />
              <span className="sr-only">
                {t(`skies.${skyOf(weatherCode)}`)}
              </span>
            </span>
            <span className="text-end whitespace-nowrap text-[#8ccbf2] tabular-nums">
              {rain >= 0.5 && t("rain", { rain })}
            </span>
            <span className="flex items-center gap-2 tabular-nums">
              <span className="sr-only">{t("range", { min, max })}</span>
              <span aria-hidden="true" className="w-7 text-end text-muted">
                {t("degrees", { value: min })}
              </span>
              <span
                aria-hidden="true"
                className="weather-range grow"
                style={
                  {
                    "--start": `${((min - coldest) / width) * 100}%`,
                    "--end": `${((coldest + width - max) / width) * 100}%`,
                  } as CSSProperties
                }
              />
              <span aria-hidden="true" className="w-7 font-semibold">
                {t("degrees", { value: max })}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Required by the licence of the forecasts. */
export function WeatherSource({ readAt }: Pick<Forecast, "readAt">) {
  const t = useTranslations("Weather");
  const format = useFormatter();
  const time = format.dateTime(new Date(readAt), {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Africa/Casablanca",
  });
  return (
    <p className="text-xs text-pretty text-muted">
      {t("updated", { time })}{" "}
      {t.rich("source", {
        link: (label) => (
          <a
            href="https://open-meteo.com/"
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2 hover:text-ink"
          >
            {label}
          </a>
        ),
      })}
    </p>
  );
}

/** Keeps the height of the panel while the forecasts arrive. */
export const WeatherLoading = () => (
  <div aria-hidden="true" className="space-y-4">
    <div className="h-12 animate-pulse rounded-2xl bg-surface" />
    <div className="h-64 animate-pulse rounded-2xl bg-surface" />
  </div>
);
