"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { removePastSeason, savePastSeason } from "@/app/season-actions";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { Button, buttonStyle } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Parcel, Season } from "@/lib/api";
import { CropOptions } from "./crop-options";
import { RotationHeader } from "./rotation-header";

type PastSeasonProps = { id: string; seasonId?: string; today: string };

/** Adds a season that is over, or corrects one. */
export function PastSeason({ id, seasonId, today }: PastSeasonProps) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find(
    (parcel) => parcel.id === id && !parcel.isArchived,
  );
  const season = parcel?.seasons.find(
    ({ id, endDate }) => id === seasonId && endDate,
  );
  if (!parcel || (seasonId && !season)) return <MissingParcel />;
  return <PastSeasonForm parcel={parcel} season={season} today={today} />;
}

function PastSeasonForm({
  parcel,
  season,
  today,
}: {
  parcel: Parcel;
  season?: Season;
  today: string;
}) {
  const t = useTranslations("PastSeason");
  const { state, isPending, fieldErrors, formProps } = useForm(savePastSeason);
  const [sowingDate, setSowingDate] = useState(season?.sowingDate ?? "");
  const exit = `/parcelles/${parcel.id}/rotation`;

  return (
    <div className="animate-rise px-5">
      <RotationHeader
        title={t(season ? "editTitle" : "addTitle")}
        subtitle={parcel.name}
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="mt-3 space-y-3">
        <input type="hidden" name="parcelId" value={parcel.id} />
        {season && <input type="hidden" name="seasonId" value={season.id} />}
        <SelectField
          label={t("crop")}
          name="crop"
          required
          defaultValue={season?.code ?? ""}
          error={
            fieldErrors.crop || fieldErrors.code ? t("errors.crop") : undefined
          }
        >
          <option value="" disabled>
            {t("choose")}
          </option>
          <CropOptions />
        </SelectField>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("sowingDate")}
            name="sowingDate"
            type="date"
            required
            min="1900-01-01"
            max={today}
            value={sowingDate}
            onChange={(event) => setSowingDate(event.target.value)}
            error={fieldErrors.sowingDate && t("errors.sowingDate")}
          />
          <Field
            label={t("endDate")}
            name="endDate"
            type="date"
            required
            min={sowingDate || undefined}
            max={today}
            defaultValue={season?.endDate ?? undefined}
            error={fieldErrors.endDate && t("errors.endDate")}
          />
        </div>
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "pending" : season ? "save" : "add")}
        </Button>
      </form>
      <div className="mt-3">
        {season ? (
          <Remove parcelId={parcel.id} seasonId={season.id} />
        ) : (
          <Link href={exit} className={buttonStyle("outline")}>
            {t("cancel")}
          </Link>
        )}
      </div>
    </div>
  );
}

function Remove({
  parcelId,
  seasonId,
}: {
  parcelId: string;
  seasonId: string;
}) {
  const t = useTranslations("PastSeason");
  const [isAsking, setIsAsking] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();

  if (!isAsking) {
    return (
      <Button variant="outline" onClick={() => setIsAsking(true)}>
        {t("remove")}
      </Button>
    );
  }
  return (
    <div
      role="group"
      aria-label={t("removeQuestion")}
      className="animate-reveal space-y-3"
    >
      <p className="font-semibold">{t("removeQuestion")}</p>
      <FormAlert code={errorCode} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" autoFocus onClick={() => setIsAsking(false)}>
          {t("keep")}
        </Button>
        <Button
          pending={isPending}
          onClick={() =>
            startTransition(async () =>
              setErrorCode(await removePastSeason(parcelId, seasonId)),
            )
          }
        >
          {t("remove")}
        </Button>
      </div>
    </div>
  );
}
