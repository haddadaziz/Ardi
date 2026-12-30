import { useFormatter, useTranslations } from "next-intl";

/** To the dirham: the centimes of a whole year only make it harder to read. */
export function useDirhams() {
  const t = useTranslations("Profitability");
  const format = useFormatter();
  const showNumber = (amount: number) =>
    // Without "+ 0", a loss of a few centimes is written "-0".
    format.number(Math.round(amount) + 0, { maximumFractionDigits: 0 });
  const showCostPerKg = (cost: number) =>
    format.number(cost, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  return {
    showNumber,
    showCostPerKg,
    showDirhams: (amount: number) =>
      t("dirhams", { amount: showNumber(amount) }),
    showPerKg: (cost: number) => t("perKg", { amount: showCostPerKg(cost) }),
    showWater: (volume: number) =>
      t("cubicMeters", { amount: showNumber(volume) }),
  };
}
