"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import {
  removeProduction,
  saveProduction,
} from "@/app/herd-production-actions";
import { alertStyle } from "@/components/animal-health/parts";
import { Missing, Remove } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Suffix } from "@/components/stock/item-form";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HerdDetail, HerdProduction, ProductionDay } from "@/lib/api";
import type { FieldErrors } from "@/lib/form-state";
import { fullName, Measures, presentOn, useYield } from "./parts";

/** The API gives no more: an older day would be written over without a word. */
const MAX_DAYS = 90;

type ProductionFormProps = {
  herd: HerdDetail | null;
  production: HerdProduction | null;
  /** The day to correct. */
  date?: string;
  today: string;
};

export function ProductionForm(props: ProductionFormProps) {
  const { herd, production, date, today } = props;
  if (!herd || !production) return <Missing what="herd" />;
  return <Form herd={herd} production={production} date={date} today={today} />;
}

function Form(
  props: ProductionFormProps & { herd: HerdDetail; production: HerdProduction },
) {
  const { herd, production, today } = props;
  const { type, days } = production;
  const t = useTranslations("ProductionForm");
  const tProduction = useTranslations("Production");
  const { user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveProduction);
  const [date, setDate] = useState(props.date ?? today);
  const saved = days.find((day) => day.date === date);

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={tProduction(saved ? `correct.${type}` : `add.${type}`)}
        subtitle={herd.name}
        exit={`/elevage/troupeaux/${herd.id}/production`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herd.id} />
        <Field
          label={t("date")}
          name="date"
          type="date"
          required
          min={days.length < MAX_DAYS ? "1950-01-01" : days.at(-1)!.date}
          max={today}
          value={date}
          onChange={(event) => setDate(event.target.value)}
          error={fieldErrors.date && t("errors.date")}
        />
        {/* Another day has its own numbers. */}
        {type === "EGG" ? (
          <Eggs
            key={date}
            saved={saved}
            hens={saved?.animalCount ?? presentOn(herd, date)}
            fieldErrors={fieldErrors}
          />
        ) : (
          <Milk
            key={date}
            herd={herd}
            saved={saved}
            // The same cows as the last time, in the same way.
            usual={saved ?? days.find((day) => day.date < date) ?? days.at(0)}
            date={date}
            fieldErrors={fieldErrors}
          />
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
      {saved && user.role === "MANAGER" && (
        <Remove
          label={t("remove")}
          question={t("removeQuestion")}
          action={() => removeProduction(herd.id, date)}
        />
      )}
    </div>
  );
}

function Eggs(props: {
  saved: ProductionDay | undefined;
  /** Present on that day. */
  hens: number;
  fieldErrors: FieldErrors;
}) {
  const { saved, hens, fieldErrors } = props;
  const t = useTranslations("ProductionForm");
  const { showYield } = useYield("EGG");
  const [collected, setCollected] = useState(String(saved?.quantity ?? ""));
  const eggs = Number(collected);
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={t("collected")}
          name="quantity"
          type="number"
          inputMode="numeric"
          step={1}
          required
          min={0}
          max={1_000_000}
          value={collected}
          onChange={(event) => setCollected(event.target.value)}
          error={fieldErrors.quantity && t("errors.invalid")}
        />
        <Field
          label={t("broken")}
          name="brokenEggs"
          type="number"
          inputMode="numeric"
          step={1}
          min={0}
          max={collected === "" ? 1_000_000 : eggs}
          defaultValue={saved?.brokenEggs ?? undefined}
          placeholder="0"
          error={fieldErrors.brokenEggs && t("errors.broken")}
        />
      </div>
      <p aria-live="polite" className="text-sm text-pretty text-muted">
        {eggs > 0 && hens > 0
          ? [t("hens", { count: hens }), showYield(eggs / hens)].join(" · ")
          : t("eggsHint")}
      </p>
      {hens > 0 && eggs > hens * 1.5 && (
        <p role="status" className={alertStyle}>
          {t("tooMany")}
        </p>
      )}
    </>
  );
}

type Measure = "ANIMALS" | "HERD";

function Milk(props: {
  herd: HerdDetail;
  saved: ProductionDay | undefined;
  usual: ProductionDay | undefined;
  date: string;
  fieldErrors: FieldErrors;
}) {
  const { herd, saved, usual, date, fieldErrors } = props;
  const t = useTranslations("ProductionForm");
  const { health } = useFarmMap();
  const measured = saved?.animals ?? [];
  const milkers = usual?.animals ?? [];
  const females = herd.animals
    .filter(
      ({ id, sex, status }) =>
        sex === "FEMALE" &&
        (status === "ACTIVE" ||
          measured.some(({ animalId }) => animalId === id)),
    )
    .toSorted(
      // Those that give milk come first.
      (a, b) =>
        Number(milkers.some(({ animalId }) => animalId === b.id)) -
        Number(milkers.some(({ animalId }) => animalId === a.id)),
    );
  const canMeasure = herd.tracking === "INDIVIDUAL" && females.length > 0;
  const [measure, setMeasure] = useState<Measure>(
    canMeasure && (!usual || usual.animals.length > 0) ? "ANIMALS" : "HERD",
  );
  const withheld = health
    .find(({ herdId }) => herdId === herd.id)
    ?.withdrawals.find(({ product }) => product === "MILK")?.animals;
  const isWithheld = (id: string) =>
    withheld?.some(
      (animal) =>
        animal.id === id &&
        animal.care.treatedOn <= date &&
        date < animal.endDate,
    );

  return (
    <>
      {canMeasure ? (
        <div
          onChange={(event) => {
            const { name, value } = event.target as HTMLInputElement;
            if (name === "measure") setMeasure(value as Measure);
          }}
        >
          <ChoiceField
            label={t("measure")}
            name="measure"
            options={[
              ["ANIMALS", t("measures.ANIMALS")],
              ["HERD", t("measures.HERD")],
            ]}
            defaultValue={measure}
          />
        </div>
      ) : (
        <input type="hidden" name="measure" value="HERD" />
      )}
      {measure === "ANIMALS" ? (
        <Measures
          legend={t("liters")}
          unit="L"
          animals={females.map((animal) => ({
            id: animal.id,
            label: fullName(animal),
            value: measured.find(({ animalId }) => animalId === animal.id)
              ?.quantity,
            note: isWithheld(animal.id) ? t("withheld") : undefined,
            isAlert: true,
          }))}
          min={0}
          max={100}
          step={0.01}
          hint={t("litersHint")}
          error={fieldErrors.animals && t("errors.animals")}
          hasError={(name) => Boolean(fieldErrors[name])}
        />
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("total")}
            name="quantity"
            type="number"
            inputMode="decimal"
            step={0.01}
            required
            min={0}
            max={1_000_000}
            defaultValue={measured.length === 0 ? saved?.quantity : undefined}
            error={fieldErrors.quantity && t("errors.invalid")}
            adornment={<Suffix>L</Suffix>}
          />
          <Field
            label={t("milked")}
            name="animalCount"
            type="number"
            inputMode="numeric"
            step={1}
            required
            min={1}
            max={presentOn(herd, date) || 1_000_000}
            defaultValue={usual?.animalCount}
            error={fieldErrors.animalCount && t("errors.milked")}
          />
        </div>
      )}
    </>
  );
}
