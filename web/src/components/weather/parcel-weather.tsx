"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { useFarmMap, useWeather } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { RotationHeader } from "@/components/rotation/rotation-header";
import type { Parcel } from "@/lib/api";
import { groupAlerts } from "@/lib/weather";
import { AlertCard, toneOf } from "./alert-card";
import {
  CurrentSky,
  ForecastDays,
  WeatherLoading,
  WeatherSource,
} from "./forecast-view";
import { SkyIcon } from "./weather-icon";

/** The forecast where the parcel is, and the alerts for its crop. */
export function ParcelWeather({ id }: { id: string }) {
  const t = useTranslations("Weather");
  const { parcels } = useFarmMap();
  const parcel = parcels.find((parcel) => parcel.id === id);
  if (!parcel || parcel.isArchived) return <MissingParcel />;
  return (
    <article key={id} className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={parcel.name}
        exit={`/parcelles/${id}`}
        exitLabel={t("backToParcel")}
      />
      <Suspense fallback={<WeatherLoading />}>
        <Content parcel={parcel} />
      </Suspense>
    </article>
  );
}

function Content({ parcel }: { parcel: Parcel }) {
  const t = useTranslations("Weather");
  const weather = useWeather();
  const place = weather?.parcels.find(({ id }) => id === parcel.id);
  if (!weather || !place) {
    return <p className="text-alert">{t("unavailable")}</p>;
  }
  const { current, days, readAt } = weather.forecasts[place.forecast];
  const alerts = groupAlerts([place], []);
  return (
    <>
      <CurrentSky current={current} />
      {alerts.length > 0 ? (
        <ul className="space-y-2">
          {alerts.map((alert) => (
            <AlertCard key={alert.key} alert={alert} />
          ))}
        </ul>
      ) : (
        <p className="text-pretty">{t(parcel.crop ? "noAlertHere" : "bare")}</p>
      )}
      <ForecastDays days={days} />
      <WeatherSource readAt={readAt} />
    </>
  );
}

/** On the page of the parcel: its next alert, or the sky of today. */
export function ParcelWeatherLink({ id }: { id: string }) {
  return (
    <Link
      href={`/parcelles/${id}/meteo`}
      className="-my-2.5 inline-flex min-h-11 items-center underline-offset-4 hover:underline"
    >
      <Suspense fallback="…">
        <Summary id={id} />
      </Suspense>
    </Link>
  );
}

function Summary({ id }: { id: string }) {
  const t = useTranslations("Weather");
  const weather = useWeather();
  const place = weather?.parcels.find((place) => place.id === id);
  const today = place && weather?.forecasts[place.forecast].days[0];
  if (!today) return <span className="text-lime">{t("see")}</span>;
  const alert = place.alerts.find(({ severity }) => severity !== "LOW");
  if (alert) {
    return (
      <span
        data-soil={toneOf(alert)}
        className="inline-flex items-center gap-2 text-(--soil)"
      >
        <span aria-hidden="true" className="size-2.5 rounded-full bg-(--soil)" />
        {t(`types.${alert.type}`)}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-2 text-lime tabular-nums">
      <SkyIcon code={today.weatherCode} className="size-5" />
      {t("degrees", { value: today.min })} / {t("degrees", { value: today.max })}
    </span>
  );
}
