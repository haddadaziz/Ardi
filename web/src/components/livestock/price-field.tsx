"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import { Field } from "@/components/ui/field";

type PriceFieldProps = {
  isPurchase: boolean;
  /** To give the price of one animal. */
  animals?: number;
  amount?: number | null;
  error?: string;
};

/** What was paid or received for all the animals. It can be written later. */
export function PriceField(props: PriceFieldProps) {
  const { isPurchase, animals = 1, error } = props;
  const t = useTranslations("AnimalPrice");
  const { showMoney } = useAmounts();
  const [amount, setAmount] = useState(String(props.amount ?? ""));
  return (
    <Field
      label={t(isPurchase ? "paid" : "received")}
      name="amount"
      type="number"
      inputMode="decimal"
      step={0.01}
      min={0}
      max={1_000_000_000}
      placeholder={t("optional")}
      value={amount}
      onChange={(event) => setAmount(event.target.value)}
      error={error && t("invalid")}
      hint={
        amount && animals > 1
          ? t("each", { amount: showMoney(Number(amount) / animals) })
          : undefined
      }
      adornment={<Suffix>DH</Suffix>}
    />
  );
}
