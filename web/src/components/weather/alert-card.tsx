"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import type { WeatherAlert } from "@/lib/api";
import type { AlertGroup } from "@/lib/weather";
import { useAlertText } from "./use-alert-text";
import { AlertIcon } from "./weather-icon";

const linkStyle = "font-semibold underline-offset-4 hover:underline";

/** Its colour, shared with the states of the soil and of the crops. */
export const toneOf = ({ severity }: Pick<WeatherAlert, "severity">) =>
  ({ LOW: undefined, MEDIUM: "WATCH", HIGH: "POOR" })[severity];

type AlertCardProps = {
  alert: AlertGroup;
  /** False on the page of the place itself. */
  hasPlaces?: boolean;
};

/** What is coming, where, what to do, and which planned works to move. */
export function AlertCard({ alert, hasPlaces = false }: AlertCardProps) {
  const t = useTranslations("Weather");
  const { showDay, showWhen } = useAlertText();
  const { parcels, buildings, point } = useFarmMap();
  const { type, value, places, tasks } = alert;
  const nameOf = (id: string) =>
    [...parcels, ...buildings].find((place) => place.id === id)?.name ?? "";
  const advice = [...new Set(places.flatMap(({ advice }) => advice))];

  return (
    <li
      data-soil={toneOf(alert)}
      className="weather-alert rounded-2xl border px-4 py-3"
    >
      <h3 className="flex items-start gap-3 font-semibold">
        <AlertIcon type={type} className="mt-0.5 size-5 text-(--soil)" />
        <span className="grow">
          {t(`types.${type}`)}
          <span className="block text-sm font-normal text-muted">
            {showWhen(alert)}
          </span>
        </span>
        <span className="text-lg text-(--soil) tabular-nums">
          {t(`values.${type}`, { value })}
        </span>
      </h3>
      {(hasPlaces || places.some(({ stage }) => isSensitive(stage))) && (
        <p className="mt-2 text-sm max-lg:leading-8">
          {places.map(({ id, kind, stage }, index) => (
            <span key={id}>
              {index > 0 && ", "}
              {hasPlaces && (
                <Link
                  href={
                    kind === "parcel"
                      ? `/parcelles/${id}/meteo`
                      : `/elevage/batiments/${id}`
                  }
                  onPointerEnter={(event) =>
                    event.pointerType === "mouse" && point(id)
                  }
                  onPointerLeave={() => point(null)}
                  className={`py-1.5 ${linkStyle}`}
                >
                  {nameOf(id)}
                </Link>
              )}
              {isSensitive(stage) && (
                <span className="text-muted">
                  {hasPlaces
                    ? ` ${t(`stages.${stage}`)}`
                    : t("cropStage", { stage: t(`stages.${stage}`) })}
                </span>
              )}
            </span>
          ))}
        </p>
      )}
      <ul className="mt-2 list-disc space-y-1 ps-4 text-sm text-pretty marker:text-(--soil)">
        {advice.map((item) => {
          const concerned = places.filter(({ advice }) =>
            advice.includes(item),
          );
          return (
            <li key={item}>
              {concerned.length === places.length
                ? t(`advice.${item}`)
                : t("onlyFor", {
                    advice: t(`advice.${item}`),
                    places: concerned.map(({ id }) => nameOf(id)).join(", "),
                  })}
            </li>
          );
        })}
      </ul>
      {tasks.length > 0 && (
        <div className="mt-2 border-t border-line pt-2 text-sm">
          <p className="text-muted">{t("disturbs")}</p>
          {tasks.map(({ id, title, scheduledDate }) => (
            <Link
              key={id}
              href={`/interventions/${id}`}
              className={`block py-1 max-lg:py-3 wrap-anywhere text-lime ${linkStyle}`}
            >
              {t("taskOn", { title, day: showDay(scheduledDate) })}
            </Link>
          ))}
        </div>
      )}
    </li>
  );
}

const isSensitive = (
  stage: WeatherAlert["stage"],
): stage is "FLOWERING" | "RIPENING" =>
  stage === "FLOWERING" || stage === "RIPENING";
