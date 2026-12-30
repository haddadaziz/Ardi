"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { readActiveAnimals } from "@/app/task-actions";
import { Suffix } from "@/components/stock/item-form";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field } from "@/components/ui/field";
import type { Animal, Herd, Task, TaskType } from "@/lib/api";
import type { FieldErrors } from "@/lib/form-state";
import { hasWithdrawal } from "./task-types";

type CareFieldsProps = {
  type: TaskType;
  herd: Herd;
  /** What is already written. */
  task?: Task;
  /** Those chosen so far. Empty for the whole herd. */
  animals: Task["animals"];
  fieldErrors: FieldErrors;
};

/** Who is cared for, how, and how long their products must wait. */
export function CareFields(props: CareFieldsProps) {
  const { type, herd, task, animals, fieldErrors } = props;
  const t = useTranslations("TaskForm");
  const isTreatment = type === "VET_TREATMENT";
  const other = herd.species === "POULTRY" ? "eggDays" : "milkDays";
  return (
    <>
      {herd.tracking === "INDIVIDUAL" && (
        <TreatedAnimals
          herdId={herd.id}
          chosen={animals}
          hasError={Boolean(fieldErrors.animalIds)}
        />
      )}
      {hasWithdrawal(type) && (
        <div className={isTreatment ? "grid grid-cols-[3fr_2fr] gap-3" : ""}>
          <Field
            label={t("dosage")}
            name="dosage"
            autoComplete="off"
            required={isTreatment}
            maxLength={120}
            placeholder={t(isTreatment ? "dosagePlaceholder" : "optional")}
            defaultValue={task?.dosage ?? undefined}
            error={fieldErrors.dosage && t("errors.required")}
          />
          {isTreatment && (
            <Field
              label={t("duration")}
              name="durationDays"
              type="number"
              inputMode="numeric"
              step={1}
              required
              min={1}
              max={365}
              defaultValue={task?.durationDays ?? 1}
              error={fieldErrors.durationDays && t("errors.quantity")}
              adornment={<Suffix>{t("days")}</Suffix>}
            />
          )}
        </div>
      )}
      {hasWithdrawal(type) && (
        <fieldset>
          <legend className="font-semibold">{t("withdrawal")}</legend>
          <p className="mb-2 text-sm text-pretty text-muted">
            {t("withdrawalHint")}
          </p>
          <div className="grid grid-cols-2 gap-3">
            {(["meatDays", other] as const).map((name) => (
              <Field
                key={name}
                label={t(name)}
                name={name}
                type="number"
                inputMode="numeric"
                step={1}
                required
                min={0}
                max={365}
                defaultValue={task?.withdrawal?.[name] ?? undefined}
                error={fieldErrors[name] && t("errors.required")}
                adornment={<Suffix>{t("days")}</Suffix>}
              />
            ))}
          </div>
        </fieldset>
      )}
    </>
  );
}

type TreatedAnimalsProps = {
  herdId: string;
  chosen: Task["animals"];
  hasError: boolean;
};

function TreatedAnimals({ herdId, chosen, hasError }: TreatedAnimalsProps) {
  const t = useTranslations("TaskForm");
  const [treated, setTreated] = useState<"ALL" | "SOME">(
    chosen.length > 0 ? "SOME" : "ALL",
  );
  const [animals, setAnimals] = useState<Animal[] | null>(null);
  useEffect(() => {
    let isLeft = false;
    void readActiveAnimals(herdId).then((animals) => {
      if (!isLeft) setAnimals(animals);
    });
    return () => {
      isLeft = true;
    };
  }, [herdId]);
  return (
    <div
      className="space-y-2"
      onChange={({ target }) => {
        const { name, value } = target as HTMLInputElement;
        if (name === "treated") setTreated(value as "ALL" | "SOME");
      }}
    >
      <ChoiceField
        label={t("treated")}
        name="treated"
        options={[
          ["ALL", t("wholeHerd")],
          ["SOME", t("someAnimals")],
        ]}
        defaultValue={treated}
      />
      {hasError && (
        <p role="alert" className="text-sm text-alert">
          {t("errors.animals")}
        </p>
      )}
      {treated === "SOME" && animals && (
        <ul className="max-h-52 animate-reveal overflow-y-auto rounded-2xl border border-field bg-surface p-1.5">
          {animals.map(({ id, tagNumber, name }) => (
            <li key={id}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 transition-colors duration-200 hover:bg-line/50 has-checked:text-lime">
                <input
                  type="checkbox"
                  name="animalIds"
                  value={id}
                  defaultChecked={chosen.some((animal) => animal.id === id)}
                  className="size-5 accent-lime"
                />
                <span className="truncate font-semibold">
                  {[tagNumber, name].filter(Boolean).join(" · ")}
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
