"use client";

import { useTranslations } from "next-intl";
import { useEffect, useEffectEvent } from "react";
import { removeBuilding, saveBuilding } from "@/app/livestock-actions";
import { PlaceSearch } from "@/components/drawing/place-search";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Building, BuildingType, Position } from "@/lib/api";
import { Missing, Remove } from "./parts";

const types: BuildingType[] = [
  "COWSHED",
  "SHEEPFOLD",
  "GOAT_SHED",
  "POULTRY_HOUSE",
  "OTHER",
];

export function EditBuilding({ id }: { id: string }) {
  const { buildings } = useFarmMap();
  const building = buildings.find((building) => building.id === id);
  return building ? (
    <BuildingEditor building={building} />
  ) : (
    <Missing what="building" />
  );
}

/** First its place on the map, then the form. It can still move until the end. */
export function BuildingEditor({ building }: { building?: Building }) {
  const t = useTranslations("BuildingForm");
  const { farm, parcels, placing, setPlacing, here, stopLocating } =
    useFarmMap();
  const start = useEffectEvent(() =>
    setPlacing({
      at: building ? [building.longitude, building.latitude] : null,
    }),
  );
  useEffect(() => {
    start();
    return () => {
      setPlacing(null);
      stopLocating();
    };
  }, [setPlacing, stopLocating]);

  if (!placing) return null;
  const { at } = placing;
  const isKnownFarm = farm.outline !== null || parcels.length > 0;
  return (
    <div className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t(building ? "editTitle" : "title")}
        subtitle={t(at ? "move" : "touch")}
        exit={building ? `/elevage/batiments/${building.id}` : "/elevage"}
        exitLabel={t("cancel")}
      />
      {at ? (
        <BuildingForm at={at} building={building} />
      ) : (
        <>
          {!isKnownFarm && <PlaceSearch />}
          {here && (
            <Button
              variant="outline"
              onClick={() => setPlacing({ at: here.at })}
            >
              <span aria-hidden="true" className="here-dot" />
              {t("here")}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

function BuildingForm({ at, building }: { at: Position; building?: Building }) {
  const t = useTranslations("BuildingForm");
  const tLivestock = useTranslations("Livestock");
  const { state, isPending, fieldErrors, formProps } = useForm(saveBuilding);

  return (
    <>
      <form {...formProps} className="animate-reveal space-y-3">
        {building && <input type="hidden" name="id" value={building.id} />}
        <input type="hidden" name="longitude" value={at[0]} />
        <input type="hidden" name="latitude" value={at[1]} />
        <Field
          label={t("name")}
          name="name"
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          required
          minLength={2}
          maxLength={60}
          defaultValue={building?.name}
          error={fieldErrors.name && t("errors.name")}
        />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("type")}
            name="type"
            required
            defaultValue={building?.type ?? ""}
            error={fieldErrors.type && t("errors.required")}
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {types.map((type) => (
              <option key={type} value={type}>
                {tLivestock(`buildings.${type}`)}
              </option>
            ))}
          </SelectField>
          <Field
            label={t("capacity")}
            name="capacity"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={1_000_000}
            placeholder="30"
            defaultValue={building?.capacity}
            error={fieldErrors.capacity && t("errors.capacity")}
          />
        </div>
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
      {building && (
        <Remove
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeBuilding(building.id)}
        />
      )}
    </>
  );
}
