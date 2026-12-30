"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { useCropName } from "@/components/parcels/use-crop-name";
import { CropOptions } from "@/components/rotation/crop-options";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import type { Parcel, ParcelSoil, SoilAdvice } from "@/lib/api";
import { SoilBadge } from "./soil-badge";
import { MeasureGauge } from "./soil-measure";

export function SoilPanel({ id, soil }: { id: string; soil: ParcelSoil }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find((parcel) => parcel.id === id);
  return parcel ? (
    <Soil key={id} parcel={parcel} soil={soil} />
  ) : (
    <MissingParcel />
  );
}

/** What the laboratory found, what it means for a crop, and what to bring. */
function Soil({ parcel, soil }: { parcel: Parcel; soil: ParcelSoil }) {
  const t = useTranslations("Soil");
  const format = useFormatter();
  const cropName = useCropName();
  const router = useRouter();
  const { user } = useFarmMap();
  const [isPending, startTransition] = useTransition();
  const [chosenId, setChosenId] = useState<string>();
  const [isAdviceShown, showAdvice] = useState(false);
  const { id, name, areaHectares, isArchived } = parcel;
  const { crop, analyses } = soil;
  const analysis = analyses.find(({ id }) => id === chosenId) ?? analyses.at(0);
  const canChange = user.role === "MANAGER" && !isArchived;
  const showDay = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    });

  return (
    <article className="animate-rise space-y-3 px-5 lg:space-y-4">
      <RotationHeader
        title={t("title")}
        subtitle={name}
        exit={`/parcelles/${id}`}
        exitLabel={t("back")}
      />
      {analysis ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              isNarrow
              label={t("chooseDate")}
              value={analysis.id}
              onChange={(event) => setChosenId(event.target.value)}
            >
              {analyses.map(({ id, analysisDate }) => (
                <option key={id} value={id}>
                  {showDay(analysisDate)}
                </option>
              ))}
            </SelectField>
            <SelectField
              isNarrow
              label={t("compare")}
              value={crop ?? ""}
              onChange={(event) => {
                const query = new URLSearchParams({
                  culture: event.target.value,
                });
                startTransition(() =>
                  router.replace(`/parcelles/${id}/sol?${query}`, {
                    scroll: false,
                  }),
                );
              }}
            >
              {/* Only offered while there is nothing to compare with. */}
              {!crop && <option value="">{t("bare")}</option>}
              <CropOptions />
            </SelectField>
          </div>
          <div
            aria-busy={isPending}
            className="space-y-3 transition-opacity duration-200 aria-busy:opacity-50 lg:space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div aria-live="polite">
                <SoilBadge level={analysis.level} />
              </div>
              {canChange && (
                <Link
                  href={`/parcelles/${id}/sol/${analysis.id}`}
                  className="-my-2.5 inline-flex min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline"
                >
                  {t("correct")}
                </Link>
              )}
            </div>
            <div
              role="group"
              aria-label={t("views")}
              className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1"
            >
              {[false, true].map((isAdvice) => (
                <button
                  key={String(isAdvice)}
                  type="button"
                  aria-pressed={isAdvice === isAdviceShown}
                  onClick={() => showAdvice(isAdvice)}
                  className="min-h-10 cursor-pointer rounded-xl font-semibold text-muted transition-colors duration-200 hover:text-ink aria-pressed:bg-ground aria-pressed:text-ink"
                >
                  {isAdvice
                    ? t("advice", { count: analysis.advice.length })
                    : t("results")}
                </button>
              ))}
            </div>
            {isAdviceShown ? (
              <section className="animate-reveal">
                {crop && (
                  <p className="text-sm text-muted">
                    {t("adviceFor", {
                      crop: cropName(crop),
                      area: format.number(areaHectares, {
                        maximumFractionDigits: 2,
                      }),
                    })}
                  </p>
                )}
                {analysis.advice.length > 0 ? (
                  <ul className="divide-y divide-line">
                    {analysis.advice.map((advice) => (
                      <AdviceRow key={advice.kind} advice={advice} />
                    ))}
                  </ul>
                ) : (
                  crop && <p className="mt-2 text-pretty">{t("noAdvice")}</p>
                )}
                <p className="mt-1 text-sm text-pretty text-muted">
                  {!crop && `${t("noDose")} `}
                  {t("disclaimer")}
                </p>
              </section>
            ) : (
              <dl className="grid animate-reveal grid-cols-2 gap-x-5 gap-y-3">
                {analysis.measures.map((measure) => (
                  <MeasureGauge key={measure.name} measure={measure} />
                ))}
              </dl>
            )}
          </div>
        </>
      ) : (
        <p className="text-pretty text-muted">
          {t(canChange ? "empty" : "emptyTechnician")}
        </p>
      )}
      {canChange && (
        <Link
          href={`/parcelles/${id}/sol/ajouter`}
          className={buttonStyle(analysis ? "outline" : "primary")}
        >
          {t(analysis ? "add" : "addFirst")}
        </Link>
      )}
    </article>
  );
}

function AdviceRow({ advice }: { advice: SoilAdvice }) {
  const t = useTranslations("Soil");
  const format = useFormatter();
  const { kind, dosePerHectare, dose } = advice;
  const weigh = (kilograms: number) =>
    kilograms >= 1000
      ? t("t", {
          value: format.number(kilograms / 1000, { maximumFractionDigits: 1 }),
        })
      : t("kg", { value: format.number(kilograms) });

  return (
    <li className="py-2">
      <p className="flex items-baseline justify-between gap-3 font-semibold">
        {t(`kinds.${kind}`)}
        {dosePerHectare !== null && (
          <span className="shrink-0 text-lime tabular-nums">
            {t("perHectare", { dose: weigh(dosePerHectare) })}
          </span>
        )}
      </p>
      <p className="flex items-baseline justify-between gap-3 text-sm text-muted">
        <span className="text-pretty">{t(`hints.${kind}`)}</span>
        {dose !== null && (
          <span className="shrink-0 tabular-nums">
            {t("total", { dose: weigh(dose) })}
          </span>
        )}
      </p>
    </li>
  );
}
