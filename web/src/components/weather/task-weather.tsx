"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { useWeather } from "@/components/map/map-context";
import { toneOf } from "./alert-card";
import { useAlertText } from "./use-alert-text";
import { AlertIcon } from "./weather-icon";

/** On the page of a planned work, when the weather is against it. */
export const TaskWeather = ({ id }: { id: string }) => (
  <Suspense>
    <Warning id={id} />
  </Suspense>
);

function Warning({ id }: { id: string }) {
  const t = useTranslations("Weather");
  const { showWhen } = useAlertText();
  for (const parcel of useWeather()?.parcels ?? []) {
    const alert = parcel.alerts.find(({ tasks }) =>
      tasks.some((task) => task.id === id),
    );
    if (!alert) continue;
    return (
      <Link
        href={`/parcelles/${parcel.id}/meteo`}
        data-soil={toneOf(alert)}
        className="weather-alert flex animate-reveal items-start gap-3 rounded-2xl border px-4 py-3 text-sm text-pretty"
      >
        <AlertIcon type={alert.type} className="size-5 text-(--soil)" />
        {t("taskWarning", {
          type: t(`types.${alert.type}`),
          when: showWhen(alert),
        })}
      </Link>
    );
  }
  return null;
}
