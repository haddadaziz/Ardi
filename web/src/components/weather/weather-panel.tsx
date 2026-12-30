"use client";

import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { useFarmMap, useWeather } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { groupAlerts } from "@/lib/weather";
import { AlertCard } from "./alert-card";
import {
  CurrentSky,
  ForecastDays,
  WeatherLoading,
  WeatherSource,
} from "./forecast-view";

/** The weather of the farm, and what it threatens on each parcel and in each building. */
export function WeatherPanel() {
  const t = useTranslations("Weather");
  const { farm } = useFarmMap();
  return (
    <article className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={farm.name}
        exit="/"
        exitLabel={t("back")}
      />
      <Suspense fallback={<WeatherLoading />}>
        <FarmWeather />
      </Suspense>
    </article>
  );
}

function FarmWeather() {
  const t = useTranslations("Weather");
  const weather = useWeather();
  if (!weather) return <p className="text-alert">{t("unavailable")}</p>;
  if (weather.farm === null) {
    return <p className="text-pretty text-muted">{t("noPlace")}</p>;
  }
  const { current, days, readAt } = weather.forecasts[weather.farm];
  const alerts = groupAlerts(weather.parcels, weather.buildings);
  return (
    <>
      <CurrentSky current={current} />
      {alerts.length > 0 ? (
        <section>
          <h2 className="pb-1.5 text-sm text-muted">{t("alerts")}</h2>
          <ul className="space-y-2">
            {alerts.map((alert) => (
              <AlertCard key={alert.key} alert={alert} hasPlaces />
            ))}
          </ul>
        </section>
      ) : (
        <p className="text-pretty">{t("noAlert")}</p>
      )}
      <ForecastDays days={days} />
      <WeatherSource readAt={readAt} />
    </>
  );
}
