"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { readSoilAdvice } from "@/app/task-actions";
import { Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import { categories } from "@/components/stock/categories";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import { Field, SelectField } from "@/components/ui/field";
import type {
  Herd,
  Labor,
  Parcel,
  SoilAdvice,
  Task,
  TaskType,
} from "@/lib/api";
import type { FieldErrors } from "@/lib/form-state";
import { roundDose } from "@/lib/tasks";
import { CareFields } from "./care-fields";
import { hasWithdrawal, isCare } from "./task-types";

const MAX_INPUTS = 20;

/** As in the database. */
const round = (quantity: number) => Math.round(quantity * 1000) / 1000;

type WorkFieldsProps = {
  type: TaskType;
  parcel?: Parcel;
  herd?: Herd;
  /** What is already written. */
  task?: Task;
  /** Already chosen, when coming from the page of an animal. */
  animals?: Task["animals"];
  fieldErrors: FieldErrors;
  /** The work is over: the stock limits what can be written. */
  isDone?: boolean;
};

/** What the work takes, asked in the same way when it is planned and once it is done. */
export function WorkFields(props: WorkFieldsProps) {
  const { type, parcel, herd, task, fieldErrors } = props;
  const t = useTranslations("TaskForm");
  return (
    <>
      {type === "FERTILIZATION" && parcel?.soil && (
        <SoilNeeds key={parcel.id} parcelId={parcel.id} />
      )}
      {/* Another type of work uses other items: the lines start again. */}
      {type !== "VET_VISIT" && <InputLines key={type} {...props} />}
      {herd && isCare(type) && (
        <CareFields
          key={herd.id}
          type={type}
          herd={herd}
          task={task}
          animals={task?.animals ?? props.animals ?? []}
          fieldErrors={fieldErrors}
        />
      )}
      <div className="grid grid-cols-2 gap-3 empty:hidden">
        {type === "IRRIGATION" && (
          <Field
            label={t("water")}
            name="waterVolumeM3"
            type="number"
            inputMode="decimal"
            step={0.001}
            min={0}
            max={1_000_000}
            placeholder={t("optional")}
            defaultValue={task?.waterVolumeM3 ?? undefined}
            error={fieldErrors.waterVolumeM3 && t("errors.quantity")}
            adornment={<Suffix>m³</Suffix>}
          />
        )}
        {type === "FEEDING" && (
          <Field
            label={t("feedDays")}
            name="durationDays"
            type="number"
            inputMode="numeric"
            step={1}
            min={1}
            max={365}
            placeholder="1"
            defaultValue={task?.durationDays ?? undefined}
            error={fieldErrors.durationDays && t("errors.quantity")}
            adornment={<Suffix>{t("days")}</Suffix>}
          />
        )}
      </div>
      {type === "PHYTO_TREATMENT" && (
        <Field
          label={t("dar")}
          name="darDays"
          type="number"
          inputMode="numeric"
          step={1}
          required
          min={0}
          max={365}
          defaultValue={task?.darDays ?? undefined}
          hint={t("darHint")}
          error={fieldErrors.darDays && t("errors.required")}
          adornment={<Suffix>{t("days")}</Suffix>}
        />
      )}
      <LaborFields labor={task?.labor ?? null} fieldErrors={fieldErrors} />
      <Field
        label={t("notes")}
        name="notes"
        autoComplete="off"
        maxLength={500}
        placeholder={t("optional")}
        defaultValue={task?.notes ?? undefined}
      />
    </>
  );
}

type Line = { key: number; itemId: string; quantity: string };

function InputLines(props: WorkFieldsProps) {
  const { type, parcel, task, fieldErrors, isDone } = props;
  const t = useTranslations("TaskForm");
  const tStock = useTranslations("Stock");
  const { stock } = useFarmMap();
  const { showQuantity } = useAmounts();
  /** The category that this work cannot do without. */
  const needed =
    type === "PHYTO_TREATMENT"
      ? "PHYTO"
      : type === "VET_TREATMENT"
        ? "VETERINARY"
        : null;
  const [lines, setLines] = useState<Line[]>(() => {
    const written = task?.type === type ? task.inputs : [];
    if (written.length === 0 && needed)
      return [{ key: 0, itemId: "", quantity: "" }];
    return written.map(({ itemId, quantity }, key) => ({
      key,
      itemId,
      quantity: String(quantity),
    }));
  });
  const usable = stock.filter(
    ({ isArchived, category }) =>
      !isArchived &&
      (category !== "VETERINARY" || hasWithdrawal(type)) &&
      (category !== "PHYTO" || type === "PHYTO_TREATMENT"),
  );
  const hasProduct = usable.some(({ category }) => category === needed);
  const change = (key: number, values: Partial<Line>) =>
    setLines((lines) =>
      lines.map((line) => (line.key === key ? { ...line, ...values } : line)),
    );

  if (usable.length === 0 || (needed && !hasProduct)) {
    return (
      <p
        className={`text-sm text-pretty ${needed ? "text-alert" : "text-muted"}`}
      >
        {t(needed ? `noProduct.${needed}` : "noItem")}
      </p>
    );
  }
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-semibold">
        {t(isCare(type) ? "products" : "inputs")}
      </legend>
      {type === "VACCINATION" && (
        <p className="text-sm text-pretty text-muted">{t("vaccineHint")}</p>
      )}
      {lines.map(({ key, itemId, quantity }) => {
        const item = usable.find(({ id }) => id === itemId);
        const amount = Number(quantity);
        const isTooMuch = item && isDone && amount > item.quantity;
        const quantityError =
          fieldErrors[`quantity-${key}`] ||
          (fieldErrors.quantity && !(amount > 0));
        return (
          <div key={key} className="rounded-2xl border border-line p-3">
            <div className="grid grid-cols-[3fr_2fr] gap-3">
              <SelectField
                isNarrow
                label={t("item")}
                name={`item-${key}`}
                required
                value={itemId}
                onChange={(event) =>
                  change(key, { itemId: event.target.value })
                }
                error={fieldErrors[`item-${key}`] && t("errors.required")}
              >
                <option value="" disabled>
                  {t("choose")}
                </option>
                {categories
                  // The products of a care come before the rest of the stock.
                  .toSorted(
                    (a, b) =>
                      Number(b === "VETERINARY") - Number(a === "VETERINARY"),
                  )
                  .map((category) => ({
                    category,
                    items: usable.filter((item) => item.category === category),
                  }))
                  .filter(({ items }) => items.length > 0)
                  .map(({ category, items }) => (
                    <optgroup
                      key={category}
                      label={tStock(`categories.${category}`)}
                    >
                      {items.map(({ id, name }) => (
                        <option
                          key={id}
                          value={id}
                          disabled={lines.some(
                            (line) => line.key !== key && line.itemId === id,
                          )}
                        >
                          {name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </SelectField>
              <Field
                label={t("quantity")}
                name={`quantity-${key}`}
                type="number"
                inputMode="decimal"
                step={0.001}
                required
                min={0.001}
                max={isDone && item ? item.quantity : 1_000_000}
                value={quantity}
                onChange={(event) =>
                  change(key, { quantity: event.target.value })
                }
                error={
                  quantityError && !isTooMuch ? t("errors.quantity") : undefined
                }
                adornment={
                  item && <Suffix>{tStock(`unitNames.${item.unit}`)}</Suffix>
                }
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <p
                aria-live="polite"
                className={`text-sm text-pretty tabular-nums ${item && amount > item.quantity ? "text-alert" : "text-muted"}`}
              >
                {item &&
                  [
                    t("inStock", {
                      quantity: showQuantity(item.quantity, item.unit),
                    }),
                    isDone &&
                      amount > 0 &&
                      !isTooMuch &&
                      t("after", {
                        quantity: showQuantity(
                          round(item.quantity - amount),
                          item.unit,
                        ),
                      }),
                    parcel &&
                      amount > 0 &&
                      t("perHectare", {
                        quantity: showQuantity(
                          roundDose(amount / parcel.areaHectares),
                          item.unit,
                        ),
                      }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
              </p>
              <button
                type="button"
                aria-label={t("removeInput", { name: item?.name ?? "" })}
                onClick={() =>
                  setLines((lines) => lines.filter((line) => line.key !== key))
                }
                className="-me-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl text-muted transition-colors duration-200 hover:bg-surface hover:text-ink"
              >
                <Icon path="M6 6l12 12M18 6L6 18" className="size-4" />
              </button>
            </div>
          </div>
        );
      })}
      {fieldErrors.inputs && (
        <p role="alert" className="text-sm text-alert">
          {t(needed ? `errors.products.${needed}` : "errors.inputs")}
        </p>
      )}
      {lines.length < Math.min(MAX_INPUTS, usable.length) && (
        <button
          type="button"
          onClick={() =>
            setLines((lines) => [
              ...lines,
              {
                key: Math.max(-1, ...lines.map(({ key }) => key)) + 1,
                itemId: "",
                quantity: "",
              },
            ])
          }
          className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-lime underline-offset-4 hover:underline"
        >
          <Icon path="M12 5v14M5 12h14" className="size-4" />
          {t("addInput")}
        </button>
      )}
    </fieldset>
  );
}

function LaborFields(props: { labor: Labor | null; fieldErrors: FieldErrors }) {
  const { labor, fieldErrors } = props;
  const t = useTranslations("TaskForm");
  const { showMoney } = useAmounts();
  const { user } = useFarmMap();
  const isManager = user.role === "MANAGER";
  const [quantity, setQuantity] = useState(String(labor?.quantity ?? ""));
  const [price, setPrice] = useState(String(labor?.unitCost ?? ""));
  const isUsed = quantity !== "";
  return (
    <fieldset>
      <legend className="sr-only">{t("labor")}</legend>
      <Field
        label={t("labor")}
        name="laborQuantity"
        type="number"
        inputMode="decimal"
        step={0.01}
        min={0.01}
        max={100_000}
        placeholder={t("optional")}
        value={quantity}
        onChange={(event) => setQuantity(event.target.value)}
        hint={
          isUsed && price !== ""
            ? t("laborTotal", {
                amount: showMoney(Number(quantity) * Number(price)),
              })
            : undefined
        }
        error={fieldErrors.laborQuantity && t("errors.quantity")}
      />
      {isUsed && (
        <div className="mt-2 grid animate-reveal grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("laborUnit")}
            name="laborUnit"
            defaultValue={labor?.unit ?? "DAY"}
          >
            <option value="DAY">{t("units.DAY")}</option>
            <option value="HOUR">{t("units.HOUR")}</option>
          </SelectField>
          {isManager && (
            <Field
              label={t("laborPrice")}
              name="laborPrice"
              type="number"
              inputMode="decimal"
              step={0.01}
              required
              min={0}
              max={100_000}
              value={price}
              onChange={(event) => setPrice(event.target.value)}
              error={fieldErrors.laborPrice && t("errors.price")}
              adornment={<Suffix>DH</Suffix>}
            />
          )}
        </div>
      )}
    </fieldset>
  );
}

const nutrients = {
  NITROGEN: "adviceN",
  PHOSPHORUS: "adviceP",
  POTASSIUM: "adviceK",
} as const;

/** What the soil lacks, in pure nutrients: the label of the fertilizer gives its share. */
function SoilNeeds({ parcelId }: { parcelId: string }) {
  const t = useTranslations("TaskForm");
  const format = useFormatter();
  const [advice, setAdvice] = useState<SoilAdvice[]>([]);
  useEffect(() => {
    let isLeft = false;
    void readSoilAdvice(parcelId).then((advice) => {
      if (!isLeft) setAdvice(advice);
    });
    return () => {
      isLeft = true;
    };
  }, [parcelId]);
  const doses = advice.flatMap(({ kind, dose }) =>
    kind in nutrients && dose
      ? t(nutrients[kind as keyof typeof nutrients], {
          dose: format.number(dose),
        })
      : [],
  );
  if (doses.length === 0) return null;
  return (
    <p className="animate-reveal rounded-2xl bg-lime/10 px-4 py-3 text-sm text-pretty">
      {t("advice", { doses: doses.join(", ") })}
    </p>
  );
}
