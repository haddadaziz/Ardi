"use client";

import { useTranslations } from "next-intl";
import { recordWeighing } from "@/app/herd-production-actions";
import { Missing } from "@/components/livestock/parts";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Suffix } from "@/components/stock/item-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HerdDetail, HerdGrowth } from "@/lib/api";
import { fullName, Measures, useWeight } from "./parts";

type WeighingFormProps = {
  herd: HerdDetail | null;
  growth: HerdGrowth | null;
  /** Weighed alone, when coming from its page. */
  animalId?: string;
  today: string;
};

export function WeighingForm(props: WeighingFormProps) {
  const { herd, growth, animalId, today } = props;
  const t = useTranslations("WeighingForm");
  const showWeight = useWeight();
  const { state, isPending, fieldErrors, formProps } = useForm(recordWeighing);
  if (!herd || !growth) return <Missing what="herd" />;
  const lastOf = (id: string) =>
    growth.weighings.find((weighing) => weighing.animalId === id)?.weightKg;
  const animals = herd.animals.filter(
    ({ id, status }) => status === "ACTIVE" && (!animalId || id === animalId),
  );
  const isBatch = herd.tracking === "BATCH";

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={herd.name}
        exit={`/elevage/troupeaux/${herd.id}/pesees${animalId ? `?animal=${animalId}` : ""}`}
        exitLabel={t("cancel")}
      />
      {!isBatch && animals.length === 0 ? (
        <p className="text-pretty text-muted">{t("noAnimal")}</p>
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="herdId" value={herd.id} />
          {animalId && <input type="hidden" name="back" value={animalId} />}
          <Field
            label={t("date")}
            name="date"
            type="date"
            required
            min="1950-01-01"
            max={today}
            defaultValue={today}
            error={fieldErrors.date && t("errors.date")}
          />
          {isBatch ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field
                  label={t("average")}
                  name="weightKg"
                  type="number"
                  inputMode="decimal"
                  step={0.001}
                  required
                  min={0.001}
                  max={2000}
                  error={fieldErrors.weightKg && t("errors.invalid")}
                  adornment={<Suffix>kg</Suffix>}
                />
                <Field
                  label={t("count")}
                  name="animalCount"
                  type="number"
                  inputMode="numeric"
                  step={1}
                  required
                  min={1}
                  max={1_000_000}
                  error={fieldErrors.animalCount && t("errors.count")}
                />
              </div>
              <p className="text-sm text-pretty text-muted">{t("batchHint")}</p>
            </>
          ) : (
            <Measures
              legend={t("weights")}
              unit="kg"
              animals={animals.map((animal) => {
                const last = lastOf(animal.id);
                return {
                  id: animal.id,
                  label: fullName(animal),
                  note: last
                    ? t("last", { weight: showWeight(last) })
                    : undefined,
                };
              })}
              min={0.001}
              max={2000}
              step={0.001}
              hint={t("weightsHint")}
              error={fieldErrors.animals && t("errors.animals")}
              hasError={(name) => Boolean(fieldErrors[name])}
            />
          )}
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "save")}
          </Button>
        </form>
      )}
    </div>
  );
}
