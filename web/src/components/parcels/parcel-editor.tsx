"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { createParcel, updateParcel } from "@/app/parcel-actions";
import { DrawingSteps } from "@/components/drawing/drawing-steps";
import { OutlineHeader } from "@/components/drawing/outline-header";
import { useDrawing } from "@/components/drawing/use-drawing";
import type { Draft } from "@/components/map/draft";
import { useFarmMap } from "@/components/map/map-context";
import { CropOptions } from "@/components/rotation/crop-options";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { IrrigationSystem, Parcel, SoilType } from "@/lib/api";
import { cornersOf, findProblem, isBeyond } from "@/lib/geometry";
import { MissingParcel } from "./parcel-sheet";

const soils: SoilType[] = ["TIRS", "HAMRI", "DEHS", "RMEL", "HARCH", "BIAD"];
const irrigations: IrrigationSystem[] = [
  "DRIP",
  "SPRINKLER",
  "GRAVITY",
  "RAINFED",
];

export function EditParcel({ id }: { id: string }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find(
    (parcel) => parcel.id === id && !parcel.isArchived,
  );
  return parcel ? <ParcelEditor parcel={parcel} /> : <MissingParcel />;
}

/** First the outline on the map, then the form. Both can still change until the end. */
export function ParcelEditor({ parcel }: { parcel?: Parcel }) {
  const t = useTranslations("Draw");
  const { farm, parcels, changeDraft } = useFarmMap();
  const router = useRouter();
  const exit = parcel ? `/parcelles/${parcel.id}` : "/";
  const draft = useDrawing({
    target: "parcel",
    polygon: parcel?.polygon,
    onCancel: () => router.push(exit),
  });
  if (!draft) return null;
  if (draft.isClosed) return <ParcelForm draft={draft} parcel={parcel} />;

  const { outline } = farm;
  return (
    <DrawingSteps
      draft={draft}
      title={t("title")}
      start={t(outline ? "startInFarm" : "start")}
      exit="/"
      // The map is already on the farm, where the parcels are.
      hasSearch={!outline}
    >
      {outline && parcels.length === 0 && (
        <Button
          variant="outline"
          onClick={() =>
            changeDraft({
              type: "start",
              target: "parcel",
              corners: cornersOf(outline),
            })
          }
        >
          {t("wholeFarm")}
        </Button>
      )}
    </DrawingSteps>
  );
}

function ParcelForm({ draft, parcel }: { draft: Draft; parcel?: Parcel }) {
  const t = useTranslations("ParcelForm");
  const tDraw = useTranslations("Draw");
  const tSoils = useTranslations("SoilTypes");
  const tIrrigation = useTranslations("Irrigation");
  const { farm } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(
    parcel ? updateParcel : createParcel,
  );
  const [crop, setCrop] = useState(parcel?.crop?.code ?? "");
  const { corners } = draft;
  const problem = findProblem(corners, true);
  // Only said: a farm can have a field away from the others.
  const isOutside =
    farm.outline !== null && isBeyond(corners, cornersOf(farm.outline));
  const submitLabel = parcel
    ? isPending
      ? "saving"
      : "save"
    : isPending
      ? "creating"
      : "create";

  return (
    <div className="animate-rise px-5">
      <OutlineHeader
        draft={draft}
        title={t(parcel ? "editTitle" : "createTitle")}
        exit={parcel ? `/parcelles/${parcel.id}` : "/"}
        warning={isOutside ? tDraw("outsideFarm") : undefined}
      />
      <form {...formProps} className="mt-3 space-y-3">
        {parcel && <input type="hidden" name="id" value={parcel.id} />}
        <input type="hidden" name="corners" value={JSON.stringify(corners)} />
        <Field
          label={t("name")}
          name="name"
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          required
          minLength={2}
          maxLength={60}
          defaultValue={parcel?.name}
          error={fieldErrors.name && t("errors.name")}
        />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("crop")}
            name="crop"
            value={crop}
            onChange={(event) => setCrop(event.target.value)}
          >
            <option value="">{t("noCrop")}</option>
            <CropOptions />
          </SelectField>
          <Field
            label={t("sowingDate")}
            name="sowingDate"
            type="date"
            min="1900-01-01"
            required={crop !== ""}
            disabled={crop === ""}
            defaultValue={parcel?.crop?.sowingDate}
            aria-label={t("sowingDate")}
            error={
              crop && fieldErrors.sowingDate
                ? t("errors.sowingDate")
                : undefined
            }
          />
        </div>
        {parcel?.crop && crop !== parcel.crop.code && (
          <p className="animate-reveal text-sm text-pretty text-muted">
            {t.rich("correctsSeason", {
              link: (text) => (
                <Link
                  href={`/parcelles/${parcel.id}/saison-suivante`}
                  className="font-semibold text-lime underline-offset-4 hover:underline"
                >
                  {text}
                </Link>
              ),
            })}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("soil")}
            name="soilType"
            required
            defaultValue={parcel?.soilType ?? ""}
            error={fieldErrors.soilType && t("errors.soilType")}
          >
            <option value="" disabled>
              {t("soilPlaceholder")}
            </option>
            {soils.map((soil) => (
              <option key={soil} value={soil}>
                {tSoils(soil)}
              </option>
            ))}
          </SelectField>
          <SelectField
            isNarrow
            label={t("irrigation")}
            name="irrigationSystem"
            required
            defaultValue={parcel?.irrigationSystem ?? ""}
            error={fieldErrors.irrigationSystem && t("errors.irrigationSystem")}
          >
            <option value="" disabled>
              {t("irrigationPlaceholder")}
            </option>
            {irrigations.map((system) => (
              <option key={system} value={system}>
                {tIrrigation(system)}
              </option>
            ))}
          </SelectField>
        </div>
        {fieldErrors.polygon && !problem && (
          <p role="alert" className="text-alert">
            {t("errors.polygon")}
          </p>
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button
          type="submit"
          pending={isPending}
          disabled={problem !== null}
          className="disabled:cursor-default disabled:opacity-40"
        >
          {t(submitLabel)}
        </Button>
      </form>
    </div>
  );
}
