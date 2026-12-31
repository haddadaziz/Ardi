"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { recordBirth } from "@/app/herd-production-actions";
import { Missing } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { Icon } from "@/components/map/map-controls";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Breeding } from "@/lib/api";
import { useMotherName } from "./breeding-panel";

const MAX_YOUNG = 10;

type BirthFormProps = {
  breeding: Breeding | undefined;
  today: string;
};

export function BirthForm({ breeding, today }: BirthFormProps) {
  const t = useTranslations("BirthForm");
  const showDay = useShowDay();
  const nameOf = useMotherName();
  const { state, isPending, fieldErrors, formProps } = useForm(recordBirth);
  if (breeding?.status !== "EXPECTED") return <Missing what="breeding" />;
  const { id, herdId, animalId, date } = breeding;

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={`${nameOf(breeding)} · ${t("bredOn", { day: showDay(date) })}`}
        exit={`/elevage/troupeaux/${herdId}/reproduction`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herdId} />
        <input type="hidden" name="id" value={id} />
        <Field
          label={t("date")}
          name="date"
          type="date"
          required
          min={date}
          max={today}
          defaultValue={today}
          error={fieldErrors.date && t("errors.date")}
        />
        {animalId ? (
          <Young
            hasError={(name) => Boolean(fieldErrors[name])}
            isTaken={Boolean(fieldErrors.tagNumber || fieldErrors.young)}
          />
        ) : (
          <>
            <Field
              label={t("quantity")}
              name="quantity"
              type="number"
              inputMode="numeric"
              required
              min={0}
              max={1_000_000}
              error={fieldErrors.quantity && t("errors.quantity")}
            />
            <label className="flex min-h-11 cursor-pointer items-center gap-3 has-checked:text-lime">
              <input
                type="checkbox"
                name="isOver"
                className="size-5 shrink-0 accent-lime"
              />
              <span>
                <span className="block font-semibold">{t("isOver")}</span>
                <span className="block text-sm text-pretty text-muted">
                  {t("isOverHint")}
                </span>
              </span>
            </label>
          </>
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
    </div>
  );
}

/** One line for each young born alive. There can be none. */
function Young(props: {
  hasError: (name: string) => boolean;
  /** The API does not say which tag it refuses. */
  isTaken: boolean;
}) {
  const { hasError, isTaken } = props;
  const t = useTranslations("BirthForm");
  const tLivestock = useTranslations("Livestock");
  const [keys, setKeys] = useState([0]);
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-semibold">{t("young")}</legend>
      {keys.length === 0 && (
        <p className="text-sm text-pretty text-muted">{t("noYoung")}</p>
      )}
      {keys.map((key, index) => (
        <div
          key={key}
          className="space-y-2 rounded-2xl border border-line p-3"
          role="group"
          aria-label={t("one", { number: index + 1 })}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("tagNumber")}
              name={`tag-${key}`}
              autoComplete="off"
              autoCapitalize="characters"
              required
              maxLength={30}
              placeholder="MA 0412"
              error={hasError(`tag-${key}`) ? t("errors.required") : undefined}
            />
            <Field
              label={t("name")}
              name={`name-${key}`}
              autoComplete="off"
              maxLength={60}
              placeholder={t("optional")}
            />
          </div>
          <ChoiceField
            label={t("sex")}
            name={`sex-${key}`}
            options={[
              ["FEMALE", tLivestock("sexes.FEMALE")],
              ["MALE", tLivestock("sexes.MALE")],
            ]}
            defaultValue="FEMALE"
          />
          <button
            type="button"
            onClick={() => setKeys((keys) => keys.filter((one) => one !== key))}
            className="min-h-11 cursor-pointer text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
          >
            {t("removeYoung")}
          </button>
        </div>
      ))}
      {isTaken && (
        <p role="alert" className="text-sm text-alert">
          {t("errors.taken")}
        </p>
      )}
      {keys.length < MAX_YOUNG && (
        <button
          type="button"
          onClick={() =>
            setKeys((keys) => [...keys, Math.max(-1, ...keys) + 1])
          }
          className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-lime underline-offset-4 hover:underline"
        >
          <Icon path="M12 5v14M5 12h14" className="size-4" />
          {t("addYoung")}
        </button>
      )}
    </fieldset>
  );
}
