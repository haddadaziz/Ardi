"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { useShowDay } from "@/components/livestock/use-show-day";
import { PageHeading } from "@/components/page-heading";
import { buttonStyle } from "@/components/ui/button";
import type { StockMovement, StockUnit } from "@/lib/api";
import { useAmounts } from "./use-amounts";

export function MissingItem() {
  const t = useTranslations("Stock");
  return (
    <div className="animate-rise space-y-4 px-5">
      <PageHeading title={t("missing")} subtitle={t("missingHint")} />
      <Link href="/stocks" className={buttonStyle("outline")}>
        {t("back")}
      </Link>
    </div>
  );
}

type MovementRowProps = {
  movement: StockMovement;
  unit: StockUnit;
  /** Of the item, in the journal of the whole stock. */
  title?: ReactNode;
  children?: ReactNode;
};

export function MovementRow(props: MovementRowProps) {
  const { movement, unit, title, children } = props;
  const t = useTranslations("Stock");
  const showDay = useShowDay();
  const { showQuantity, showMoney } = useAmounts();
  const { type, reason, date, quantity, totalCost } = movement;
  const { notes, recordedBy, task, harvestLot, herd } = movement;
  const origin = task
    ? { href: `/interventions/${task.id}`, name: task.title }
    : harvestLot
      ? { href: `/recoltes/${harvestLot.id}`, name: harvestLot.lotCode }
      : herd && { href: `/elevage/troupeaux/${herd.id}`, name: herd.name };
  const isIn = type === "IN";
  const reasonName = t(`reasons.${reason}`);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-3 py-2">
      <div className="min-w-0 grow basis-0">
        <p className="font-semibold wrap-anywhere">{title ?? reasonName}</p>
        <p className="text-sm text-pretty wrap-anywhere text-muted">
          {[title && reasonName, showDay(date), recordedBy, notes]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {origin && (
          <Link
            href={origin.href}
            className="inline-flex min-h-9 max-lg:min-h-11 items-center text-sm font-semibold wrap-anywhere text-lime underline-offset-4 hover:underline"
          >
            {origin.name}
          </Link>
        )}
      </div>
      <div className="shrink-0 text-end tabular-nums">
        <p className={`font-semibold ${isIn ? "text-lime" : ""}`}>
          {isIn ? "+" : "−"}
          {showQuantity(quantity, unit)}
        </p>
        {totalCost !== null && (
          <p className="text-sm text-muted">{showMoney(totalCost)}</p>
        )}
      </div>
      {children}
    </li>
  );
}
