"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { recordStockMovement } from "@/app/stock-actions";
import { Fact } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { StockItemDetail } from "@/lib/api";
import { Suffix } from "./item-form";
import { MissingItem } from "./parts";
import { useAmounts } from "./use-amounts";

const reasons = ["USE", "LOSS", "PURCHASE", "COUNT"] as const;
type Reason = (typeof reasons)[number];

type MovementFormProps = {
  item: StockItemDetail | null;
  /** From the button that opened the page. */
  reason?: string;
  today: string;
};

export function StockMovementForm({ item, ...props }: MovementFormProps) {
  return item && !item.isArchived ? (
    <Form key={item.id} item={item} {...props} />
  ) : (
    <MissingItem />
  );
}

/** Three decimals, as in the database: 0.1 + 0.2 must read 0.3. */
const round = (quantity: number) => Math.round(quantity * 1000) / 1000;

function Form({
  item,
  reason: asked,
  today,
}: MovementFormProps & { item: StockItemDetail }) {
  const t = useTranslations("StockMovementForm");
  const tStock = useTranslations("Stock");
  const { user } = useFarmMap();
  const { showQuantity, showMoney } = useAmounts();
  const { state, isPending, fieldErrors, formProps } =
    useForm(recordStockMovement);
  const allowed = reasons.filter(
    (reason) =>
      user.role === "MANAGER" || reason === "USE" || reason === "LOSS",
  );
  const [reason, setReason] = useState<Reason>(
    allowed.find((reason) => reason === asked) ?? "USE",
  );
  const [quantityText, setQuantity] = useState("");
  const [priceText, setPrice] = useState("");
  const { id, name, unit, quantity: before } = item;
  const quantity = Number(quantityText);
  const isOut = reason === "USE" || reason === "LOSS";
  const isCount = reason === "COUNT";
  const isPurchase = reason === "PURCHASE";
  const after = round(
    isCount ? quantity : isOut ? before - quantity : before + quantity,
  );
  const gap = round(quantity - before);
  const unitName = tStock(`unitNames.${unit}`);
  const isLow = after < item.lowStockThreshold;

  function quantityError() {
    if (!fieldErrors.quantity) return;
    if (isOut && quantity > before) {
      return t("errors.tooMuch", { quantity: showQuantity(before, unit) });
    }
    if (isCount && quantityText && gap === 0) return t("errors.same");
    return t("errors.quantity");
  }

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={name}
        subtitle={t("inStock", { quantity: showQuantity(before, unit) })}
        exit={`/stocks/${id}`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="itemId" value={id} />
        <input type="hidden" name="reason" value={reason} />
        <div
          role="group"
          aria-label={t("reason")}
          className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1"
        >
          {allowed.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={reason === value}
              onClick={() => setReason(value)}
              className="min-h-10 cursor-pointer rounded-xl font-semibold text-muted transition-colors duration-200 hover:text-ink aria-pressed:bg-ground aria-pressed:text-ink"
            >
              {tStock(`reasons.${value}`)}
            </button>
          ))}
        </div>
        <div className={isPurchase ? "grid grid-cols-2 gap-3" : ""}>
          <Field
            label={t(isCount ? "counted" : "quantity")}
            name="quantity"
            type="number"
            inputMode="decimal"
            step={0.001}
            required
            min={isCount ? 0 : 0.001}
            max={isOut ? before : 1_000_000}
            value={quantityText}
            onChange={(event) => setQuantity(event.target.value)}
            error={quantityError()}
            adornment={<Suffix>{unitName}</Suffix>}
          />
          {isPurchase && (
            <Field
              label={t("price")}
              name="unitCost"
              type="number"
              inputMode="decimal"
              step={0.01}
              required
              min={0}
              max={100_000}
              value={priceText}
              onChange={(event) => setPrice(event.target.value)}
              error={fieldErrors.unitCost && t("errors.price")}
              adornment={
                <Suffix>
                  {tStock("moneyPerUnit", { amount: "DH", unit: unitName })}
                </Suffix>
              }
            />
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field
            label={t("date")}
            name="date"
            type="date"
            required
            min="1950-01-01"
            max={today}
            defaultValue={today}
            error={fieldErrors.date && t("errors.date")}
          />
          <Field
            label={t("notes")}
            name="notes"
            autoComplete="off"
            maxLength={300}
            placeholder={t("optional")}
          />
        </div>
        {/* Checked before saving: a missing zero shows at once. */}
        {quantityText && after >= 0 && (
          <dl className="animate-reveal divide-y divide-line border-y border-line">
            {isPurchase && priceText && (
              <Fact label={t("total")}>
                {showMoney(quantity * Number(priceText))}
              </Fact>
            )}
            {isCount ? (
              <Fact label={t("gap")}>
                {gap > 0 ? "+" : gap < 0 ? "−" : ""}
                {showQuantity(Math.abs(gap), unit)}
              </Fact>
            ) : (
              <Fact label={t("after")}>
                <span className={isLow ? "text-alert" : ""}>
                  {showQuantity(after, unit)}
                </span>
              </Fact>
            )}
          </dl>
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
    </div>
  );
}
