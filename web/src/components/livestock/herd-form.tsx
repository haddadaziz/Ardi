"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { removeHerd, saveHerd } from "@/app/livestock-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Herd, HerdTracking, Species } from "@/lib/api";
import { Missing, Remove } from "./parts";
import { PriceField } from "./price-field";

const speciesList: Species[] = ["CATTLE", "SHEEP", "GOAT", "POULTRY", "CAMEL"];

/** Cattle and camels have ear tags, poultry never does. The others leave the choice. */
const imposedTracking: Partial<Record<Species, HerdTracking>> = {
  CATTLE: "INDIVIDUAL",
  CAMEL: "INDIVIDUAL",
  POULTRY: "BATCH",
};

export function EditHerd({ id }: { id: string }) {
  const { herds } = useFarmMap();
  const herd = herds.find((herd) => herd.id === id);
  return herd ? <HerdForm herd={herd} /> : <Missing what="herd" />;
}

type HerdFormProps = {
  herd?: Herd;
  /** Of a new herd. */
  buildingId?: string;
  today?: string;
};

export function HerdForm({ herd, buildingId, today }: HerdFormProps) {
  const t = useTranslations("HerdForm");
  const tLivestock = useTranslations("Livestock");
  const { buildings } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveHerd);
  const [species, setSpecies] = useState<Species | "">("");
  const [choice, setChoice] = useState<HerdTracking>("BATCH");
  const [entryType, setEntryType] = useState("PURCHASE");
  const tracking = species && (imposedTracking[species] ?? choice);
  const home = herd ? herd.buildingId : buildingId;
  const exit = herd
    ? `/elevage/troupeaux/${herd.id}`
    : buildingId
      ? `/elevage/batiments/${buildingId}`
      : "/elevage";

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(herd ? "editTitle" : "title")}
        subtitle={herd ? tLivestock(`species.${herd.species}`) : t("subtitle")}
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        {herd && <input type="hidden" name="id" value={herd.id} />}
        <Field
          label={t("name")}
          name="name"
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          required
          minLength={2}
          maxLength={60}
          defaultValue={herd?.name}
          error={fieldErrors.name && t("errors.name")}
        />
        <div className={herd ? "" : "grid grid-cols-2 gap-3"}>
          {!herd && (
            <SelectField
              isNarrow
              label={t("species")}
              name="species"
              required
              value={species}
              onChange={(event) => setSpecies(event.target.value as Species)}
              error={fieldErrors.species && t("errors.required")}
            >
              <option value="" disabled>
                {t("choose")}
              </option>
              {speciesList.map((species) => (
                <option key={species} value={species}>
                  {tLivestock(`species.${species}`)}
                </option>
              ))}
            </SelectField>
          )}
          <SelectField
            isNarrow
            label={t("building")}
            name="buildingId"
            defaultValue={home ?? ""}
          >
            <option value="">{t("noBuilding")}</option>
            {buildings.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        </div>
        {!herd && species && (
          <>
            <input type="hidden" name="tracking" value={tracking} />
            {!imposedTracking[species] && (
              <fieldset className="animate-reveal">
                <legend className="mb-1 font-semibold">{t("tracking")}</legend>
                <div className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1">
                  {(["BATCH", "INDIVIDUAL"] as const).map((value) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={tracking === value}
                      onClick={() => setChoice(value)}
                      className="min-h-10 cursor-pointer rounded-xl font-semibold text-muted transition-colors duration-200 hover:text-ink aria-pressed:bg-ground aria-pressed:text-ink"
                    >
                      {t(`trackings.${value}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
            {tracking === "BATCH" ? (
              <div className="grid animate-reveal grid-cols-2 gap-3">
                <Field
                  label={t("quantity")}
                  name="quantity"
                  type="number"
                  inputMode="numeric"
                  required
                  min={1}
                  max={1_000_000}
                  error={fieldErrors.quantity && t("errors.quantity")}
                />
                <Field
                  label={t("arrival")}
                  name="date"
                  type="date"
                  required
                  min="1950-01-01"
                  max={today}
                  defaultValue={today}
                  error={fieldErrors.date && t("errors.date")}
                />
                <div className={entryType === "PURCHASE" ? "" : "col-span-2"}>
                  <SelectField
                    isNarrow
                    label={t("entryType")}
                    name="entryType"
                    value={entryType}
                    onChange={(event) => setEntryType(event.target.value)}
                  >
                    {(["PURCHASE", "INITIAL", "BIRTH"] as const).map((type) => (
                      <option key={type} value={type}>
                        {tLivestock(`movements.${type}`)}
                      </option>
                    ))}
                  </SelectField>
                </div>
                {entryType === "PURCHASE" && (
                  <PriceField
                    isPurchase
                    error={fieldErrors["entry.amount"] ?? fieldErrors.amount}
                  />
                )}
              </div>
            ) : (
              <p className="animate-reveal text-sm text-pretty text-muted">
                {t("individualHint")}
              </p>
            )}
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("breed")}
            name="breed"
            autoComplete="off"
            maxLength={60}
            placeholder={t("optional")}
            defaultValue={herd?.breed ?? undefined}
          />
          <Field
            label={t("origin")}
            name="origin"
            autoComplete="off"
            maxLength={120}
            placeholder={t("optional")}
            defaultValue={herd?.origin ?? undefined}
          />
        </div>
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : herd ? "save" : "create")}
        </Button>
      </form>
      {herd && (
        <Remove
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeHerd(herd.id)}
        />
      )}
    </div>
  );
}
