"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { removeDisease, saveDisease } from "@/app/animal-health-actions";
import { Missing, Remove } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { AnimalDisease, HerdDetail } from "@/lib/api";

type DiseaseFormProps = {
  herd: HerdDetail | null;
  disease?: AnimalDisease;
  /** Already chosen, when coming from its page. */
  animalId?: string;
  today: string;
};

export function DiseaseForm({ herd, ...props }: DiseaseFormProps) {
  return herd ? <Form herd={herd} {...props} /> : <Missing what="herd" />;
}

function Form({
  herd,
  disease,
  animalId,
  today,
}: DiseaseFormProps & { herd: HerdDetail }) {
  const t = useTranslations("DiseaseForm");
  const tHealth = useTranslations("Health");
  const { user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveDisease);
  const names = useId();
  const active = herd.animals.filter(({ status }) => status === "ACTIVE");
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(disease ? "editTitle" : "title")}
        subtitle={[disease?.animalTag, herd.name].filter(Boolean).join(" · ")}
        exit={`/elevage/troupeaux/${herd.id}/sante`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herd.id} />
        {disease && <input type="hidden" name="id" value={disease.id} />}
        {!disease && active.length > 0 && (
          <SelectField
            label={t("animal")}
            name="animalId"
            defaultValue={animalId ?? ""}
            error={fieldErrors.animalId && t("errors.animal")}
          >
            <option value="">{t("wholeHerd")}</option>
            {active.map(({ id, tagNumber, name }) => (
              <option key={id} value={id}>
                {[tagNumber, name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </SelectField>
        )}
        <div className="grid grid-cols-[3fr_2fr] gap-3">
          <Field
            label={t("name")}
            name="name"
            list={names}
            placeholder={t(`placeholders.${herd.species}`)}
            autoComplete="off"
            required
            minLength={2}
            maxLength={60}
            defaultValue={disease?.name}
            error={fieldErrors.name && t("errors.name")}
          />
          {/* Only suggestions: any other name is accepted. */}
          <datalist id={names}>
            {t(`known.${herd.species}`)
              .split(", ")
              .map((name) => (
                <option key={name} value={name} />
              ))}
          </datalist>
          <SelectField
            isNarrow
            label={t("severity")}
            name="severity"
            defaultValue={disease?.severity ?? "MEDIUM"}
          >
            {(["LOW", "MEDIUM", "HIGH"] as const).map((severity) => (
              <option key={severity} value={severity}>
                {tHealth(`severities.${severity}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className={disease ? "grid grid-cols-2 gap-3" : ""}>
          <Field
            label={t("observedOn")}
            name="observedOn"
            type="date"
            required
            min="1950-01-01"
            max={today}
            defaultValue={disease?.observedOn ?? today}
            error={fieldErrors.observedOn && t("errors.date")}
          />
          {disease && (
            <Field
              label={t("resolvedOn")}
              name="resolvedOn"
              type="date"
              min="1950-01-01"
              max={today}
              defaultValue={disease.resolvedOn ?? undefined}
              error={fieldErrors.resolvedOn && t("errors.resolvedOn")}
            />
          )}
        </div>
        <Field
          label={t("notes")}
          name="notes"
          autoComplete="off"
          maxLength={300}
          placeholder={t("optional")}
          defaultValue={disease?.notes ?? undefined}
        />
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : disease ? "save" : "create")}
        </Button>
      </form>
      {disease && user.role === "MANAGER" && (
        <Remove
          isSmall
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeDisease(herd.id, disease.id)}
        />
      )}
    </div>
  );
}
