"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { useViewMode } from "@/components/map/use-view-mode";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { useCropName } from "@/components/parcels/use-crop-name";
import { buttonStyle } from "@/components/ui/button";
import type { Parcel, Season, Suggestion } from "@/lib/api";
import { AlertCard } from "./rotation-alert";
import { RotationHeader } from "./rotation-header";
import { Plot, SeasonStrip } from "./season-strip";

const adviceStyle =
  "flex flex-col items-center gap-1.5 rounded-2xl border border-field bg-surface p-2 text-sm font-semibold transition duration-200";

type RotationProps = { suggestions: Suggestion[]; today: string };

export function RotationPanel({
  id,
  ...props
}: RotationProps & { id: string }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find((parcel) => parcel.id === id);
  return parcel ? (
    <Rotation key={id} parcel={parcel} {...props} />
  ) : (
    <MissingParcel />
  );
}

/** The crops of a parcel over the years, and what should come next. */
function Rotation({
  parcel,
  suggestions,
  today,
}: RotationProps & { parcel: Parcel }) {
  const t = useTranslations("Rotation");
  const { user, crops, previewCrop } = useFarmMap();
  const { is3D } = useViewMode();
  const { id, name, crop, seasons, rotationAlert, isArchived } = parcel;
  const [chosenId, setChosenId] = useState<string>();
  const selected = seasons.find(({ id }) => id === chosenId) ?? seasons.at(0);

  // The plants of the chosen season grow again on the map.
  const past = selected?.endDate ? selected : undefined;
  useEffect(() => {
    if (!past || chosenId !== past.id) return;
    previewCrop({ code: past.code, sowingDate: past.sowingDate });
    return () => previewCrop(null);
  }, [past, chosenId, previewCrop]);

  const canChange = user.role === "MANAGER" && !isArchived;
  const isPlanned = crop !== null && crop.sowingDate > today;
  const isOrchard = crops.some(
    ({ code, isPerennial }) => code === crop?.code && isPerennial,
  );
  const hasAdvice = suggestions.length > 0 && !isOrchard && !isArchived;

  return (
    <article className="animate-rise space-y-3 px-5 lg:space-y-4">
      <RotationHeader
        title={t("title")}
        subtitle={name}
        exit={`/parcelles/${id}`}
        exitLabel={t("back")}
      />
      {crop && rotationAlert && !isArchived && (
        <AlertCard alert={rotationAlert} code={crop.code} />
      )}
      {selected ? (
        <section className="space-y-3">
          <SeasonStrip
            seasons={seasons}
            selectedId={selected.id}
            onSelect={({ id }) => setChosenId(id)}
          />
          <SeasonDetail
            season={selected}
            today={today}
            href={
              canChange
                ? selected.endDate
                  ? `/parcelles/${id}/rotation/${selected.id}`
                  : `/parcelles/${id}/modifier`
                : undefined
            }
          />
          {seasons.length > 1 && (
            <p className="text-sm text-pretty text-muted max-lg:hidden">
              {t(is3D ? "hint" : "hintFlat")}
            </p>
          )}
        </section>
      ) : (
        <p className="text-pretty text-muted">{t("empty")}</p>
      )}
      {hasAdvice && (
        <section>
          <h2 className="font-semibold">{t("suggestions")}</h2>
          <p className="text-sm text-pretty text-muted">
            {t(`reasons.${suggestions[0].reason}`)}
          </p>
          <ul className="mt-2 grid grid-cols-3 gap-2">
            {suggestions.map(({ code }) => (
              <li key={code}>
                <Advice
                  code={code}
                  href={
                    canChange && !isPlanned
                      ? `/parcelles/${id}/saison-suivante?culture=${code}`
                      : undefined
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      )}
      {canChange && (
        <div className={isPlanned ? "" : "grid grid-cols-2 gap-3"}>
          {!isPlanned && (
            <Link
              href={`/parcelles/${id}/saison-suivante`}
              className={buttonStyle("primary")}
            >
              {t(crop ? (isOrchard ? "replace" : "next") : "start")}
            </Link>
          )}
          <Link
            href={`/parcelles/${id}/rotation/ajouter`}
            className={buttonStyle("outline")}
          >
            {t("addPast")}
          </Link>
        </div>
      )}
    </article>
  );
}

function SeasonDetail({
  season,
  today,
  href,
}: {
  season: Season;
  today: string;
  href?: string;
}) {
  const t = useTranslations("Rotation");
  const format = useFormatter();
  const cropName = useCropName();
  const { code, sowingDate, endDate } = season;
  const show = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-1.5 lg:py-2.5">
      <div aria-live="polite" className="min-w-0">
        <p className="truncate font-semibold">{cropName(code)}</p>
        <p className="text-sm text-muted">
          {endDate
            ? t("dates", { from: show(sowingDate), to: show(endDate) })
            : t(sowingDate > today ? "planned" : "since", {
                date: show(sowingDate),
              })}
        </p>
      </div>
      {href && (
        <Link
          href={href}
          className="inline-flex min-h-11 shrink-0 items-center font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("correct")}
        </Link>
      )}
    </div>
  );
}

function Advice({ code, href }: { code: string; href?: string }) {
  const cropName = useCropName();
  const content = (
    <>
      <Plot code={code} className="h-6 w-full rounded-lg" />
      <span className="max-w-full truncate">{cropName(code)}</span>
    </>
  );
  return href ? (
    <Link
      href={href}
      className={`${adviceStyle} hover:border-muted active:scale-[0.98]`}
    >
      {content}
    </Link>
  ) : (
    <div className={adviceStyle}>{content}</div>
  );
}
