"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { saveAnimalLot } from "@/app/harvest-actions";
import { WithdrawalNotice } from "@/components/animal-health/parts";
import { useYield } from "@/components/herd-production/parts";
import { Missing } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import { useShowPlace } from "@/components/tasks/task-sheet";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type {
  AnimalLot,
  Herd,
  HerdProduction,
  HerdWithdrawal,
} from "@/lib/api";
import { addDays, daysBetween } from "@/lib/days";
import { MissingAnimalLot, TRAY } from "./parts";

/** The same limit as the API. */
const MAX_DAYS = 31;

type AnimalLotFormProps = {
  herdId: string;
  lot?: AnimalLot;
  /** What was written down for each day. */
  production: HerdProduction | null;
  /** The lots of the herd, to go on from the last one. */
  others?: AnimalLot[];
  today: string;
};

export function EditAnimalLot(props: {
  lot: AnimalLot | null;
  production: HerdProduction | null;
  today: string;
}) {
  const { lot, ...others } = props;
  return lot ? (
    <AnimalLotForm key={lot.id} herdId={lot.herdId} lot={lot} {...others} />
  ) : (
    <MissingAnimalLot />
  );
}

export function AnimalLotForm(props: AnimalLotFormProps) {
  const { herds } = useFarmMap();
  const herd = herds.find(({ id }) => id === props.herdId);
  if (!herd || !props.production) return <Missing what="herd" />;
  return <Form {...props} herd={herd} production={props.production} />;
}

/** Says at once what cannot be sold on these days. The API checks it again. */
function Form(
  props: AnimalLotFormProps & { herd: Herd; production: HerdProduction },
) {
  const { herd, lot, production, others = [], today } = props;
  const { type } = production;
  const t = useTranslations("AnimalLots");
  const { showMoney } = useAmounts();
  const { showAmount } = useYield(type);
  const { user, health } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveAnimalLot);
  const [firstDay, setFirstDay] = useState(
    lot?.firstDay ?? firstFreeDay(others, today),
  );
  const [lastDay, setLastDay] = useState(lot?.lastDay ?? today);
  const [quantity, setQuantity] = useState(String(lot?.quantity ?? ""));
  const [estimated, setEstimated] = useState(
    String(lot?.estimatedPricePerUnit ?? ""),
  );
  const [actual, setActual] = useState(String(lot?.actualPricePerUnit ?? ""));
  const price = actual || estimated;
  const isKept = firstDay === lot?.firstDay && lastDay === lot.lastDay;
  // A lot marked since its declaration can still receive its price.
  const withdrawals = isKept
    ? []
    : (health.find(({ herdId }) => herdId === herd.id)?.withdrawals ?? [])
        .filter(({ product }) => product === type)
        .flatMap((withdrawal) => during(withdrawal, firstDay, lastDay));
  // Nobody can tell the eggs of a treated hen from the others.
  const isBlocked = withdrawals.some(({ animals }) => animals.length === 0);
  const noted = production.days.filter(
    ({ date }) => firstDay <= date && date <= lastDay,
  );
  const sellable = noted.reduce(
    (sum, day) => sum + day.quantity - day.withheld - (day.brokenEggs ?? 0),
    0,
  );
  const exit = lot
    ? `/elevage/lots/${lot.id}`
    : `/elevage/troupeaux/${herd.id}/production`;
  useShowPlace({ parcelId: null, herdId: herd.id });

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(lot ? "form.editTitle" : `form.title.${type}`)}
        subtitle={[lot?.lotCode, herd.name].filter(Boolean).join(" · ")}
        exit={exit}
        exitLabel={t("form.cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herd.id} />
        {lot && <input type="hidden" name="id" value={lot.id} />}
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("form.firstDay")}
            name="firstDay"
            type="date"
            required
            min={lastDay ? addDays(lastDay, 1 - MAX_DAYS) : "1950-01-01"}
            max={lastDay || today}
            value={firstDay}
            onChange={(event) => setFirstDay(event.target.value)}
            error={fieldErrors.firstDay && t("form.firstDayError")}
          />
          <Field
            label={t("form.lastDay")}
            name="lastDay"
            type="date"
            required
            min="1950-01-01"
            max={today}
            value={lastDay}
            onChange={(event) => setLastDay(event.target.value)}
            error={fieldErrors.lastDay && t("form.invalid")}
          />
        </div>
        <WithdrawalNotice withdrawals={withdrawals} />
        {!isBlocked && (
          <>
            <div className="grid grid-cols-[3fr_2fr] gap-3">
              <Field
                label={t("form.quantity")}
                name="quantity"
                type="number"
                inputMode={type === "EGG" ? "numeric" : "decimal"}
                step={type === "EGG" ? 1 : 0.01}
                required
                min={type === "EGG" ? 1 : 0.01}
                max={100_000_000}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                error={fieldErrors.quantity && t("form.invalid")}
                adornment={<Suffix>{t(`quantityUnits.${type}`)}</Suffix>}
              />
              <SelectField
                isNarrow
                label={t("quality")}
                name="qualityGrade"
                defaultValue={lot?.qualityGrade ?? "A"}
                error={fieldErrors.qualityGrade && t("form.invalid")}
              >
                {(["A", "B", "C"] as const).map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </SelectField>
            </div>
            <p aria-live="polite" className="text-sm text-pretty text-muted">
              {noted.length > 0
                ? t("form.noted", { amount: showAmount(sellable) })
                : t("form.notNoted")}
            </p>
            {user.role === "MANAGER" && (
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["estimatedPrice", estimated, setEstimated],
                    ["actualPrice", actual, setActual],
                  ] as const
                ).map(([key, value, setValue]) => (
                  <Field
                    key={key}
                    label={t(key)}
                    name={`${key}PerUnit`}
                    type="number"
                    inputMode="decimal"
                    step={0.001}
                    min={0}
                    max={10_000}
                    placeholder={t("form.optional")}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    error={fieldErrors[`${key}PerUnit`] && t("form.invalid")}
                    adornment={<Suffix>{t(`units.${type}`)}</Suffix>}
                  />
                ))}
              </div>
            )}
            {price && (
              <p className="animate-reveal text-end text-sm text-muted tabular-nums">
                {[
                  type === "EGG" &&
                    t("tray", { amount: showMoney(Number(price) * TRAY) }),
                  quantity &&
                    t("form.value", {
                      amount: showMoney(Number(quantity) * Number(price)),
                    }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            )}
            <FormAlert code={isPending ? undefined : state.errorCode} />
            <Button type="submit" pending={isPending}>
              {t(isPending ? "form.saving" : lot ? "form.save" : "form.create")}
            </Button>
          </>
        )}
      </form>
    </div>
  );
}

/** The day after the last lot, or today when it is too far. */
function firstFreeDay(lots: AnimalLot[], today: string): string {
  const last = lots.at(0)?.lastDay;
  if (!last || last >= today || daysBetween(last, today) > MAX_DAYS)
    return today;
  return addDays(last, 1);
}

/** The part of a withdrawal that falls on some days. */
function during(
  withdrawal: HerdWithdrawal,
  firstDay: string,
  lastDay: string,
): HerdWithdrawal[] {
  const { care, endDate, animals } = withdrawal;
  const covers = (treatedOn: string, end: string) =>
    treatedOn <= lastDay && firstDay < end;
  if (animals.length === 0)
    return covers(care.treatedOn, endDate) ? [withdrawal] : [];
  const own = animals.filter((animal) =>
    covers(animal.care.treatedOn, animal.endDate),
  );
  return own.length > 0 ? [{ ...withdrawal, animals: own }] : [];
}
