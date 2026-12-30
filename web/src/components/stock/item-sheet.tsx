"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { restoreStockItem, undoStockMovement } from "@/app/stock-actions";
import { Fact, linkStyle, Remove, Rows } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button, buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { StockItemDetail } from "@/lib/api";
import { isLowStock } from "@/lib/low-stock";
import { MissingItem, MovementRow } from "./parts";
import { useAmounts } from "./use-amounts";

export function ItemSheet({ item }: { item: StockItemDetail | null }) {
  return item ? <Sheet key={item.id} item={item} /> : <MissingItem />;
}

/** What is left of an item, what it is worth, and its journal. */
function Sheet({ item }: { item: StockItemDetail }) {
  const t = useTranslations("Stock");
  const { user } = useFarmMap();
  const { showQuantity, showMoney } = useAmounts();
  const { id, name, category, unit, quantity, lowStockThreshold } = item;
  const { status, isArchived, unitCost, value, movements, undoableId } = item;
  const isManager = user.role === "MANAGER";
  const isLow = isLowStock(item);
  const page = `/stocks/${id}`;

  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={name}
        subtitle={t(`categories.${category}`)}
        exit="/stocks"
        exitLabel={t("back")}
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p
          aria-live="polite"
          className={`text-4xl font-bold tracking-tight tabular-nums rtl:tracking-normal ${isLow ? "text-alert" : "text-lime"}`}
        >
          {showQuantity(quantity, unit)}
        </p>
        {isManager && !isArchived && (
          <span className="flex gap-4 font-semibold">
            <Link href={`${page}/mouvement?type=COUNT`} className={linkStyle}>
              {t("countStock")}
            </Link>
            <Link href={`${page}/modifier`} className={linkStyle}>
              {t("edit")}
            </Link>
          </span>
        )}
      </div>
      {isLow && (
        <p className="rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty text-alert">
          {status === "OUT"
            ? t("out")
            : t("low", { threshold: showQuantity(lowStockThreshold, unit) })}
        </p>
      )}
      {isArchived && (
        <p className="text-sm text-pretty text-muted">{t("isArchived")}</p>
      )}
      <dl className="divide-y divide-line border-y border-line">
        <Fact label={t("threshold")}>
          {lowStockThreshold > 0
            ? showQuantity(lowStockThreshold, unit)
            : t("noThreshold")}
        </Fact>
        {unitCost !== null && value !== null && quantity > 0 && (
          <>
            <Fact label={t("averagePrice")}>
              {t("moneyPerUnit", {
                amount: showMoney(unitCost),
                unit: t(`unitNames.${unit}`),
              })}
            </Fact>
            <Fact label={t("value")}>{showMoney(value)}</Fact>
          </>
        )}
      </dl>
      {isArchived ? (
        isManager && <Restore id={id} />
      ) : (
        <div
          className={
            isManager && quantity > 0 ? "grid grid-cols-2 gap-3" : undefined
          }
        >
          {quantity > 0 && (
            <Link
              href={`${page}/mouvement?type=USE`}
              className={buttonStyle(isManager ? "outline" : "primary")}
            >
              {t("takeOut")}
            </Link>
          )}
          {isManager && (
            <Link
              href={`${page}/mouvement?type=PURCHASE`}
              className={buttonStyle("primary")}
            >
              {t("buy")}
            </Link>
          )}
        </div>
      )}
      <section>
        <h2 className="text-sm text-muted">{t("movements")}</h2>
        {movements.length === 0 ? (
          <p className="mt-1 text-pretty">{t("noMovement")}</p>
        ) : (
          <Rows
            rows={movements.map((movement, index) => (
              <MovementRow key={movement.id} movement={movement} unit={unit}>
                {isManager && movement.id === undoableId && (
                  <div className="basis-full">
                    {/* Not the first line when it was written down after its day. */}
                    {index > 0 && (
                      <p className="text-sm text-muted">{t("lastRecorded")}</p>
                    )}
                    <Remove
                      isSmall
                      label={t("undo")}
                      question={t("undoQuestion")}
                      action={() => undoStockMovement(id, movement.id)}
                    />
                  </div>
                )}
              </MovementRow>
            ))}
          />
        )}
      </section>
    </article>
  );
}

function Restore({ id }: { id: string }) {
  const t = useTranslations("Stock");
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();
  return (
    <div className="space-y-3">
      <FormAlert code={errorCode} />
      <Button
        variant="outline"
        pending={isPending}
        onClick={() =>
          startTransition(async () => setErrorCode(await restoreStockItem(id)))
        }
      >
        {t("restore")}
      </Button>
    </div>
  );
}
