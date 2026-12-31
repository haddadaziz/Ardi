"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { removeAnimal, saveAnimal } from "@/app/livestock-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Animal, EntryType, HerdDetail } from "@/lib/api";
import { Missing, Remove } from "./parts";
import { PriceField } from "./price-field";

type AnimalFormProps = {
  herd: HerdDetail | null;
  /** The animal to correct. */
  animalId?: string;
  today: string;
};

export function AnimalForm({ herd, animalId, today }: AnimalFormProps) {
  const animal = herd?.animals.find(({ id }) => id === animalId);
  if (!herd || herd.tracking === "BATCH") return <Missing what="herd" />;
  if (animalId && !animal) return <Missing what="animal" />;
  return <Form herd={herd} animal={animal} today={today} />;
}

function Form({
  herd,
  animal,
  today,
}: {
  herd: HerdDetail;
  animal?: Animal;
  today: string;
}) {
  const t = useTranslations("AnimalForm");
  const tLivestock = useTranslations("Livestock");
  const { user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveAnimal);
  const entryTypes: EntryType[] =
    user.role === "MANAGER" ? ["INITIAL", "PURCHASE", "BIRTH"] : ["BIRTH"];
  const [entryType, setEntryType] = useState<EntryType>(entryTypes[0]);
  const isBorn = animal
    ? herd.movements.some(
        ({ animalId, type }) => animalId === animal.id && type === "BIRTH",
      )
    : entryType === "BIRTH";
  const mothers = herd.animals.filter(
    ({ id, sex }) => sex === "FEMALE" && id !== animal?.id,
  );
  const isMotherElsewhere =
    animal?.motherId && !mothers.some(({ id }) => id === animal.motherId);
  const exit = `/elevage/troupeaux/${herd.id}${animal ? `/animaux/${animal.id}` : ""}`;

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(animal ? "editTitle" : "title")}
        subtitle={herd.name}
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herd.id} />
        {animal && <input type="hidden" name="id" value={animal.id} />}
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("tagNumber")}
            name="tagNumber"
            autoComplete="off"
            autoCapitalize="characters"
            required
            maxLength={30}
            placeholder="MA 0412"
            defaultValue={animal?.tagNumber}
            error={
              fieldErrors.tagNumber &&
              t(
                fieldErrors.tagNumber === "taken"
                  ? "errors.taken"
                  : "errors.invalid",
              )
            }
          />
          <Field
            label={t("name")}
            name="name"
            autoComplete="off"
            maxLength={60}
            placeholder={t("optional")}
            defaultValue={animal?.name ?? undefined}
          />
        </div>
        <ChoiceField
          label={t("sex")}
          name="sex"
          options={[
            ["FEMALE", tLivestock("sexes.FEMALE")],
            ["MALE", tLivestock("sexes.MALE")],
          ]}
          defaultValue={animal?.sex ?? "FEMALE"}
        />
        {fieldErrors.sex && (
          <p role="alert" className="text-sm text-alert">
            {t("errors.isMother")}
          </p>
        )}
        {!animal &&
          (entryTypes.length > 1 ? (
            <SelectField
              label={t("entryType")}
              name="entryType"
              value={entryType}
              onChange={(event) =>
                setEntryType(event.target.value as EntryType)
              }
            >
              {entryTypes.map((type) => (
                <option key={type} value={type}>
                  {tLivestock(`movements.${type}`)}
                </option>
              ))}
            </SelectField>
          ) : (
            <input type="hidden" name="entryType" value={entryType} />
          ))}
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("birthDate")}
            name="birthDate"
            type="date"
            required={isBorn}
            min="1950-01-01"
            max={today}
            defaultValue={
              animal
                ? (animal.birthDate ?? undefined)
                : isBorn
                  ? today
                  : undefined
            }
            error={fieldErrors.birthDate && t("errors.invalid")}
          />
          {!animal && !isBorn && (
            <Field
              label={t("entryDate")}
              name="entryDate"
              type="date"
              required
              min="1950-01-01"
              max={today}
              defaultValue={today}
              error={fieldErrors.entryDate && t("errors.invalid")}
            />
          )}
          <SelectField
            isNarrow
            label={t("mother")}
            name="motherId"
            defaultValue={animal?.motherId ?? ""}
            error={fieldErrors.motherId && t("errors.mother")}
          >
            <option value="">{t("unknown")}</option>
            {isMotherElsewhere && (
              <option value={animal.motherId!}>{animal.motherTag}</option>
            )}
            {mothers.map(({ id, tagNumber, name }) => (
              <option key={id} value={id}>
                {[tagNumber, name].filter(Boolean).join(" · ")}
              </option>
            ))}
          </SelectField>
          <Field
            label={t("breed")}
            name="breed"
            autoComplete="off"
            maxLength={60}
            placeholder={herd.breed ?? t("optional")}
            defaultValue={animal?.breed ?? undefined}
          />
        </div>
        {!animal && entryType === "PURCHASE" && (
          <PriceField isPurchase error={fieldErrors.amount} />
        )}
        <Field
          label={t("nationalId")}
          name="nationalId"
          autoComplete="off"
          maxLength={40}
          placeholder={t("optional")}
          defaultValue={animal?.nationalId ?? undefined}
        />
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : animal ? "save" : "add")}
        </Button>
      </form>
      {animal && (
        <Remove
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeAnimal(herd.id, animal.id)}
        />
      )}
    </div>
  );
}
