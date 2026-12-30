"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { removeSoilAnalysis, saveSoilAnalysis } from "@/app/soil-actions";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button, buttonStyle } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Parcel, SoilAnalysis } from "@/lib/api";

/** The limits of the API: far above a real soil, they catch a wrong unit. */
const MEASURES = [
  { name: "ph", unit: "", min: 3, max: 11 },
  { name: "organicMatter", unit: "%", min: 0, max: 100 },
  { name: "nitrogenN", unit: "mg/kg", min: 0, max: 500 },
  { name: "phosphorusP", unit: "mg/kg", min: 0, max: 1000 },
  { name: "potassiumK", unit: "mg/kg", min: 0, max: 5000 },
  { name: "salinityEC", unit: "dS/m", min: 0, max: 100 },
] as const;

type SoilFormProps = { analysis?: SoilAnalysis; today: string };

/** Adds the results of a laboratory, or corrects them. */
export function SoilForm({ id, ...props }: SoilFormProps & { id: string }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find(
    (parcel) => parcel.id === id && !parcel.isArchived,
  );
  return parcel ? <Form parcel={parcel} {...props} /> : <MissingParcel />;
}

function Form({ parcel, analysis, today }: SoilFormProps & { parcel: Parcel }) {
  const t = useTranslations("SoilForm");
  const { state, isPending, fieldErrors, formProps } =
    useForm(saveSoilAnalysis);
  const exit = `/parcelles/${parcel.id}/sol`;

  return (
    <div className="animate-rise px-5">
      <RotationHeader
        title={t(analysis ? "editTitle" : "addTitle")}
        subtitle={parcel.name}
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="mt-2.5 space-y-2.5">
        <input type="hidden" name="parcelId" value={parcel.id} />
        {analysis && (
          <input type="hidden" name="analysisId" value={analysis.id} />
        )}
        <Field
          label={t("analysisDate")}
          name="analysisDate"
          type="date"
          required
          min="1950-01-01"
          max={today}
          defaultValue={analysis?.analysisDate}
          error={fieldErrors.analysisDate && t("invalid")}
        />
        <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
          {MEASURES.map(({ name, unit, min, max }) => (
            <Field
              key={name}
              label={t(name)}
              name={name}
              type="number"
              inputMode="decimal"
              step="any"
              required
              min={min}
              max={max}
              defaultValue={analysis?.[name]}
              error={fieldErrors[name] && t("invalid")}
              adornment={
                unit && (
                  <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-sm text-muted">
                    {unit}
                  </span>
                )
              }
            />
          ))}
        </div>
        <SelectField
          label={t("salinityMethod")}
          name="salinityMethod"
          required
          defaultValue={analysis?.salinityMethod ?? ""}
          error={fieldErrors.salinityMethod && t("required")}
        >
          <option value="" disabled>
            {t("choose")}
          </option>
          {(["SATURATED_PASTE", "EXTRACT_1_5"] as const).map((method) => (
            <option key={method} value={method}>
              {t(`methods.${method}`)}
            </option>
          ))}
        </SelectField>
        <p className="text-sm text-pretty text-muted">{t("methodHint")}</p>
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "pending" : analysis ? "save" : "add")}
        </Button>
      </form>
      <div className="mt-2.5">
        {analysis ? (
          <Remove parcelId={parcel.id} analysisId={analysis.id} />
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
  analysisId,
}: {
  parcelId: string;
  analysisId: string;
}) {
  const t = useTranslations("SoilForm");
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
              setErrorCode(await removeSoilAnalysis(parcelId, analysisId)),
            )
          }
        >
          {t("remove")}
        </Button>
      </div>
    </div>
  );
}
