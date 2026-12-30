import { useFormatter, useTranslations } from "next-intl";
import type { StockUnit } from "@/lib/api";

/** Quantities and prices, written the same way on every page of the stock. */
export function useAmounts() {
  const t = useTranslations("Stock");
  const format = useFormatter();
  const showQuantity = (quantity: number, unit: StockUnit) =>
    t(`units.${unit}`, { quantity });
  const showMoney = (amount: number) =>
    t("money", {
      amount: format.number(amount, {
        minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
        maximumFractionDigits: 2,
      }),
    });
  return { showQuantity, showMoney };
}
