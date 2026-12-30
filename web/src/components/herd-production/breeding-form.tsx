"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { addBreeding } from "@/app/herd-production-actions";
import { alertStyle } from "@/components/animal-health/parts";
import { Missing } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Breeding, HerdDetail } from "@/lib/api";
import { fullName } from "./parts";

type BreedingFormProps = {
  herd: HerdDetail | null;
  breedings: Breeding[] | null;
  /** Already chosen, when coming from its page. */
  animalId?: string;
  today: string;
};

export function BreedingForm({ herd, breedings, ...props }: BreedingFormProps) {
  if (!herd || !breedings || herd.species === "POULTRY")
    return <Missing what="herd" />;
  return <Form herd={herd} breedings={breedings} {...props} />;
}

function Form(
  props: BreedingFormProps & { herd: HerdDetail; breedings: Breeding[] },
) {
  const { herd, breedings, animalId, today } = props;
  const t = useTranslations("BreedingForm");
  const showDay = useShowDay();
  const { state, isPending, fieldErrors, formProps } = useForm(addBreeding);
  const mothers = herd.animals.filter(
    ({ sex, status }) => sex === "FEMALE" && status === "ACTIVE",
  );
  const [motherId, setMotherId] = useState(
    mothers.some(({ id }) => id === animalId) ? animalId! : "",
  );
  const isBatch = herd.tracking === "BATCH";
  const open = breedings.find(
    (breeding) =>
      breeding.animalId === motherId && breeding.status === "EXPECTED",
  );
  const back = `/elevage/troupeaux/${herd.id}/reproduction${animalId ? `?animal=${animalId}` : ""}`;

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={herd.name}
        exit={back}
        exitLabel={t("cancel")}
      />
      {!isBatch && mothers.length === 0 ? (
        <p className="text-pretty text-muted">{t("noMother")}</p>
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="herdId" value={herd.id} />
          {isBatch ? (
            <Field
              label={t("females")}
              name="females"
              type="number"
              inputMode="numeric"
              required
              min={1}
              max={herd.headcount || 1_000_000}
              hint={t("max", { count: herd.headcount })}
              error={fieldErrors.females && t("errors.females")}
            />
          ) : (
            <SelectField
              label={t("mother")}
              name="animalId"
              required
              value={motherId}
              onChange={(event) => setMotherId(event.target.value)}
              error={fieldErrors.animalId && t("errors.mother")}
            >
              <option value="" disabled>
                {t("choose")}
              </option>
              {mothers.map((animal) => (
                <option key={animal.id} value={animal.id}>
                  {fullName(animal)}
                </option>
              ))}
            </SelectField>
          )}
          {!isBatch && open && (
            <p role="status" className={alertStyle}>
              {t("replaces", { day: showDay(open.date) })}
            </p>
          )}
          <ChoiceField
            label={t("type")}
            name="type"
            options={[
              ["MATING", t("types.MATING")],
              ["INSEMINATION", t("types.INSEMINATION")],
            ]}
            defaultValue="MATING"
          />
          <Field
            label={t(isBatch ? "firstDay" : "date")}
            name="date"
            type="date"
            required
            min="1950-01-01"
            max={today}
            defaultValue={today}
            hint={t("dateHint")}
            error={fieldErrors.date && t("errors.date")}
          />
          <Field
            label={t("sire")}
            name="sire"
            autoComplete="off"
            maxLength={60}
            placeholder={t("sirePlaceholder")}
          />
          <Field
            label={t("notes")}
            name="notes"
            autoComplete="off"
            maxLength={300}
            placeholder={t("optional")}
          />
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "save")}
          </Button>
        </form>
      )}
    </div>
  );
}
