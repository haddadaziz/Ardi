"use client";

import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import type { Animal, HerdDetail, HerdProduction, StockUnit } from "@/lib/api";

const ARRIVALS = ["INITIAL", "BIRTH", "PURCHASE", "TRANSFER_IN"];

/** The animals that were there on a day. */
export const presentOn = ({ movements }: HerdDetail, day: string) =>
  movements
    .filter(({ date }) => date <= day)
    .reduce(
      (sum, { type, quantity }) =>
        sum + (ARRIVALS.includes(type) ? quantity : -quantity),
      0,
    );

export const fullName = ({
  tagNumber,
  name,
}: Pick<Animal, "tagNumber" | "name">) =>
  [tagNumber, name].filter(Boolean).join(" · ");

/** Less than a kilo is easier to read in grams. */
export function useWeight() {
  const t = useTranslations("HerdProduction");
  return (kilos: number) =>
    kilos < 1
      ? t("grams", { weight: Math.round(kilos * 1000) })
      : t("kilos", { weight: Math.round(kilos * 100) / 100 });
}

/** What one animal gets when a quantity is shared by the herd. */
export function useShare() {
  const { showQuantity } = useAmounts();
  const showWeight = useWeight();
  return (quantity: number, unit: StockUnit) =>
    unit === "KG"
      ? showWeight(quantity)
      : showQuantity(Math.round(quantity * 100) / 100, unit);
}

/** Liters and liters for an animal, or eggs and the laying rate. */
export function useYield(type: HerdProduction["type"]) {
  const t = useTranslations("Production");
  const format = useFormatter();
  const showAmount = (quantity: number) =>
    t(`amounts.${type}`, { quantity: Math.round(quantity * 10) / 10 });
  const showRate = (value: number) =>
    type === "EGG"
      ? format.number(value, { style: "percent", maximumFractionDigits: 1 })
      : t("amounts.MILK", { quantity: Math.round(value * 10) / 10 });
  const showYield = (value: number) =>
    t(`yields.${type}`, { value: showRate(value) });
  return { showAmount, showRate, showYield };
}

/** One of the few numbers that matter, at the top of a page. */
export function Figure(props: {
  label: string;
  value: string;
  hint?: ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-2xl bg-surface px-4 py-3">
      <p className="text-sm text-muted">{props.label}</p>
      <p className="text-2xl font-bold tracking-tight wrap-anywhere tabular-nums rtl:tracking-normal">
        {props.value}
      </p>
      {props.hint && <p className="text-sm text-muted">{props.hint}</p>}
    </div>
  );
}

type MeasuresProps = {
  legend: string;
  unit: string;
  animals: {
    id: string;
    label: string;
    value?: number;
    /** Such as a milk that cannot be sold, or the weight before. */
    note?: string;
    isAlert?: boolean;
  }[];
  min: number;
  max: number;
  step: number;
  hint: string;
  error?: string;
  hasError: (name: string) => boolean;
};

/** One number for each animal. An empty field means that it was not measured. */
export function Measures(props: MeasuresProps) {
  const { legend, unit, animals, min, max, step, hint, error } = props;
  const format = useFormatter();
  return (
    <fieldset>
      <legend className="font-semibold">{legend}</legend>
      <p
        role={error ? "alert" : undefined}
        className={`mb-1 text-sm text-pretty ${error ? "text-alert" : "text-muted"}`}
      >
        {error ?? hint}
      </p>
      <ul className="divide-y divide-line rounded-2xl border border-line px-3">
        {animals.map(({ id, label, value, note, isAlert }) => (
          <li key={id}>
            <label className="flex items-center justify-between gap-3 py-1.5">
              <span className="min-w-0">
                <span className="block truncate font-semibold">{label}</span>
                {note && (
                  <span
                    className={`block text-sm ${isAlert ? "text-alert" : "text-muted"}`}
                  >
                    {note}
                  </span>
                )}
              </span>
              <span className="relative w-28 shrink-0">
                <input
                  type="number"
                  inputMode="decimal"
                  name={`animal-${id}`}
                  min={min}
                  max={max}
                  step={step}
                  defaultValue={value}
                  placeholder={format.number(0)}
                  aria-invalid={props.hasError(`animal-${id}`)}
                  className="h-11 w-full rounded-xl border border-field bg-surface px-3 pe-9 tabular-nums transition-colors duration-200 outline-none placeholder:text-field hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20 aria-invalid:border-alert"
                />
                <Suffix>{unit}</Suffix>
              </span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
