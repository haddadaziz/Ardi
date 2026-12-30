"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { startNextSeason } from "@/app/season-actions";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { useCropName } from "@/components/parcels/use-crop-name";
import { Button, buttonStyle } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { NextCrops, Parcel } from "@/lib/api";
import { CropOptions } from "./crop-options";
import { AlertCard } from "./rotation-alert";
import { RotationHeader } from "./rotation-header";
import { Plot } from "./season-strip";

const REST = "REST";
/** Old enough for the preview to show full-grown plants. */
const LONG_AGO = "2000-01-01";

type NextSeasonProps = { next: NextCrops; chosen: string; today: string };

export function NextSeason({ id, ...props }: NextSeasonProps & { id: string }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find(
    (parcel) => parcel.id === id && !parcel.isArchived,
  );
  if (!parcel) return <MissingParcel />;
  const isPlanned = parcel.crop && parcel.crop.sowingDate > props.today;
  return isPlanned ? (
    <PlannedCrop parcel={parcel} />
  ) : (
    <NextSeasonForm key={id} parcel={parcel} {...props} />
  );
}

/** A crop that is not sown yet has no end: it can only be corrected. */
function PlannedCrop({ parcel }: { parcel: Parcel }) {
  const t = useTranslations("NextSeason");
  const tRotation = useTranslations("Rotation");
  return (
    <div className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={t("planned")}
        exit={`/parcelles/${parcel.id}/rotation`}
        exitLabel={tRotation("title")}
      />
      <Link
        href={`/parcelles/${parcel.id}/modifier`}
        className={buttonStyle("primary")}
      >
        {t("edit")}
      </Link>
    </div>
  );
}

/** The advice follows the choice, before anything is saved. */
function NextSeasonForm({
  parcel,
  next,
  chosen,
  today,
}: NextSeasonProps & { parcel: Parcel }) {
  const t = useTranslations("NextSeason");
  const tRotation = useTranslations("Rotation");
  const cropName = useCropName();
  const { previewCrop } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(startNextSeason);
  const isKnown = next.crops.some(({ code }) => code === chosen);
  const [crop, setCrop] = useState(isKnown ? chosen : "");
  const [endDate, setEndDate] = useState(today);
  const current = parcel.crop;
  const isRest = crop === REST;
  const isCrop = crop !== "" && !isRest;
  const alert = next.crops.find(({ code }) => code === crop)?.alert;
  const suggestion = next.suggestions.find(({ code }) => code === crop);

  useEffect(() => {
    if (!isCrop) return;
    previewCrop({ code: crop, sowingDate: LONG_AGO });
    return () => previewCrop(null);
  }, [crop, isCrop, previewCrop]);

  return (
    <div className="animate-rise px-5">
      <RotationHeader
        title={t("title")}
        subtitle={parcel.name}
        exit={`/parcelles/${parcel.id}/rotation`}
        exitLabel={tRotation("title")}
      />
      <form {...formProps} className="mt-2.5 space-y-2.5">
        <input type="hidden" name="parcelId" value={parcel.id} />
        {current && (
          <Field
            label={t("end", { crop: cropName(current.code) })}
            name="endDate"
            type="date"
            required
            min={current.sowingDate}
            max={today}
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            error={fieldErrors.endDate && t("errors.endDate")}
          />
        )}
        {next.suggestions.length > 0 && (
          <div role="group" aria-label={tRotation("suggestions")}>
            <p aria-hidden="true" className="mb-1 font-semibold">
              {tRotation("suggestions")}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {next.suggestions.map(({ code }) => (
                <button
                  key={code}
                  type="button"
                  aria-pressed={code === crop}
                  onClick={() => setCrop(code)}
                  className="flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-field bg-surface p-2 text-sm font-semibold text-muted transition duration-200 hover:border-muted active:scale-[0.98] aria-pressed:border-lime aria-pressed:bg-lime/10 aria-pressed:text-ink"
                >
                  <Plot code={code} className="h-6 w-full rounded-lg" />
                  <span className="max-w-full truncate">{cropName(code)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("crop")}
            name="crop"
            required
            value={crop}
            onChange={(event) => setCrop(event.target.value)}
            error={
              (fieldErrors.crop || fieldErrors.code) && !crop
                ? t("errors.crop")
                : undefined
            }
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {current && <option value={REST}>{t("rest")}</option>}
            <CropOptions />
          </SelectField>
          <Field
            label={t("sowingDate")}
            name="sowingDate"
            type="date"
            required={!isRest}
            disabled={isRest}
            min={
              current ? endDate : (parcel.seasons.at(0)?.endDate ?? undefined)
            }
          />
        </div>
        {fieldErrors.sowingDate && !isRest && (
          <p role="alert" className="animate-reveal text-sm text-alert">
            {t("errors.sowingDate")}
          </p>
        )}
        <div aria-live="polite" className="empty:hidden">
          {isCrop && alert && (
            <AlertCard key={crop} alert={alert} code={crop} />
          )}
          {suggestion && (
            <p
              key={crop}
              className="animate-reveal rounded-2xl border border-lime/40 bg-lime/10 px-4 py-3 text-sm text-pretty"
            >
              <strong className="block text-base">{t("good")}</strong>
              {tRotation(`reasons.${suggestion.reason}`)}
            </p>
          )}
        </div>
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(
            isPending
              ? "pending"
              : isRest
                ? "submitRest"
                : alert
                  ? "submitAnyway"
                  : "submit",
          )}
        </Button>
      </form>
    </div>
  );
}
