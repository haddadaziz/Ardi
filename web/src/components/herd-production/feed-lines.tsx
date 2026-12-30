"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Icon } from "@/components/map/map-controls";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import { Field, SelectField } from "@/components/ui/field";
import type { StockItem } from "@/lib/api";
import type { FieldErrors } from "@/lib/form-state";
import { useShare } from "./parts";

const MAX_LINES = 20;

/** As in the database. */
export const round = (quantity: number) => Math.round(quantity * 1000) / 1000;

export type FeedLine = { key: number; itemId: string; quantity: string };

/** The lines of a form, that the person fills, adds and removes. */
export function useFeedLines(first: Omit<FeedLine, "key">[]) {
  const [lines, setLines] = useState<FeedLine[]>(() =>
    (first.length > 0 ? first : [{ itemId: "", quantity: "" }]).map(
      (line, key) => ({ ...line, key }),
    ),
  );
  const change = (key: number, values: Partial<FeedLine>) =>
    setLines((lines) =>
      lines.map((line) => (line.key === key ? { ...line, ...values } : line)),
    );
  const add = () =>
    setLines((lines) => [
      ...lines,
      {
        key: Math.max(-1, ...lines.map(({ key }) => key)) + 1,
        itemId: "",
        quantity: "",
      },
    ]);
  const remove = (key: number) =>
    setLines((lines) => lines.filter((line) => line.key !== key));
  return { lines, setLines, change, add, remove };
}

type FeedLinesProps = ReturnType<typeof useFeedLines> & {
  items: StockItem[];
  headcount: number;
  /** The quantity feeds the herd for so many days. */
  days: number;
  /** It leaves the stock now, that limits it. */
  isGiven?: boolean;
  fieldErrors: FieldErrors;
};

export function FeedLines(props: FeedLinesProps) {
  const { lines, change, add, remove, items, headcount, days } = props;
  const { isGiven = false, fieldErrors } = props;
  const t = useTranslations("FeedingForm");
  const tStock = useTranslations("Stock");
  const { showQuantity } = useAmounts();
  const showShare = useShare();
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 font-semibold">{t("feeds")}</legend>
      {lines.map(({ key, itemId, quantity }) => {
        const item = items.find(({ id }) => id === itemId);
        const amount = Number(quantity);
        const isTooMuch = isGiven && item && amount > item.quantity;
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
              </SelectField>
              <Field
                label={t(isGiven ? "quantity" : "perDay")}
                name={`quantity-${key}`}
                type="number"
                inputMode="decimal"
                step={0.001}
                required
                min={0.001}
                max={isGiven && item ? item.quantity : 1_000_000}
                value={quantity}
                onChange={(event) =>
                  change(key, { quantity: event.target.value })
                }
                error={
                  fieldErrors[`quantity-${key}`] && !isTooMuch
                    ? t("errors.invalid")
                    : undefined
                }
                adornment={
                  item && <Suffix>{tStock(`unitNames.${item.unit}`)}</Suffix>
                }
              />
            </div>
            <div className="flex min-h-11 items-center justify-between gap-3">
              <p
                aria-live="polite"
                className={`text-sm text-pretty tabular-nums ${isTooMuch ? "text-alert" : "text-muted"}`}
              >
                {item &&
                  [
                    isTooMuch || !isGiven
                      ? t("inStock", {
                          quantity: showQuantity(item.quantity, item.unit),
                        })
                      : t("after", {
                          quantity: showQuantity(
                            round(item.quantity - amount),
                            item.unit,
                          ),
                        }),
                    amount > 0 &&
                      headcount > 0 &&
                      days > 0 &&
                      t("perAnimal", {
                        quantity: showShare(
                          amount / days / headcount,
                          item.unit,
                        ),
                      }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
              </p>
              {/* A ration can end up empty, what is given out cannot. */}
              {(!isGiven || lines.length > 1) && (
                <button
                  type="button"
                  aria-label={t("removeLine", { name: item?.name ?? "" })}
                  onClick={() => remove(key)}
                  className="-me-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-2xl text-muted transition-colors duration-200 hover:bg-surface hover:text-ink"
                >
                  <Icon path="M6 6l12 12M18 6L6 18" className="size-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
      {(fieldErrors.lines || fieldErrors.inputs) && (
        <p role="alert" className="text-sm text-alert">
          {t("errors.feeds")}
        </p>
      )}
      {lines.length < Math.min(MAX_LINES, items.length) && (
        <button
          type="button"
          onClick={add}
          className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-lime underline-offset-4 hover:underline"
        >
          <Icon path="M12 5v14M5 12h14" className="size-4" />
          {t("addLine")}
        </button>
      )}
    </fieldset>
  );
}

/** Nothing can be written before the feed is in the stock. */
export function NoFeed() {
  const t = useTranslations("FeedingForm");
  return <p className="text-pretty text-muted">{t("noFeed")}</p>;
}
