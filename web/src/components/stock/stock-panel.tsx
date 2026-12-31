"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { buttonStyle } from "@/components/ui/button";
import type { StockItem } from "@/lib/api";
import { isLowStock } from "@/lib/low-stock";
import { categories } from "./categories";
import { useAmounts } from "./use-amounts";

/** Above, a search helps more than scrolling. */
const LONG_LIST = 10;

/** What must be bought again, then every item under its category. */
export function StockPanel() {
  const t = useTranslations("Stock");
  const { stock, user } = useFarmMap();
  const { showMoney } = useAmounts();
  const [text, setText] = useState("");
  const isManager = user.role === "MANAGER";
  const isEmpty = stock.length === 0;
  const current = stock.filter(({ isArchived }) => !isArchived);
  const archived = stock.filter(({ isArchived }) => isArchived);
  const value = current.reduce((sum, { value }) => sum + (value ?? 0), 0);

  const search = text.trim().toLocaleLowerCase();
  const found = current.filter(({ name }) =>
    name.toLocaleLowerCase().includes(search),
  );
  const low = found.filter(isLowStock);
  const others = found.filter((item) => !low.includes(item));

  return (
    <div className="animate-rise space-y-4">
      <div className="px-5">
        <PageHeading
          title={t("title")}
          subtitle={
            isEmpty
              ? t(isManager ? "empty" : "emptyTechnician")
              : [
                  t("count", { count: current.length }),
                  isManager && t("worth", { amount: showMoney(value) }),
                ]
                  .filter(Boolean)
                  .join(" · ")
          }
        />
      </div>
      {/* Above the list: it can be long. */}
      {(isManager || !isEmpty) && (
        <div
          className={`px-5 ${isManager && !isEmpty ? "grid grid-cols-[2fr_3fr] gap-3" : ""}`}
        >
          {!isEmpty && (
            <Link href="/stocks/journal" className={buttonStyle("outline")}>
              {t("journal")}
            </Link>
          )}
          {isManager && (
            <Link href="/stocks/nouveau" className={buttonStyle("primary")}>
              {t(isEmpty ? "addFirst" : "add")}
            </Link>
          )}
        </div>
      )}
      {current.length > LONG_LIST && (
        <div className="px-5">
          <input
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            aria-label={t("search")}
            placeholder={t("search")}
            className="h-control w-full rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 outline-none placeholder:text-muted hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20"
          />
        </div>
      )}
      {!isEmpty && (
        <div className="space-y-3 px-2">
          {search && found.length === 0 && (
            <p className="px-3 text-muted">{t("noMatch")}</p>
          )}
          {low.length > 0 && (
            <section className="rounded-2xl bg-alert/10 py-2">
              <h2 className="px-3 pb-1 text-sm font-semibold text-alert">
                {t("toBuy")}
              </h2>
              {low.map((item) => (
                <ItemRow key={item.id} item={item} isLow />
              ))}
            </section>
          )}
          {categories
            .map((category) => ({
              category,
              items: others.filter((item) => item.category === category),
            }))
            .filter(({ items }) => items.length > 0)
            .map(({ category, items }) => (
              <section key={category}>
                <h2 className="px-3 pb-1 text-sm text-muted">
                  {t(`categories.${category}`)}
                </h2>
                {items.map((item) => (
                  <ItemRow key={item.id} item={item} />
                ))}
              </section>
            ))}
          {archived.length > 0 && !search && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-muted hover:text-ink">
                {t("archived", { count: archived.length })}
              </summary>
              {archived.map((item) => (
                <ItemRow key={item.id} item={item} />
              ))}
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function ItemRow({ item, isLow }: { item: StockItem; isLow?: boolean }) {
  const t = useTranslations("Stock");
  const { showQuantity } = useAmounts();
  const { id, name, category, unit, quantity, lowStockThreshold } = item;
  return (
    <Link
      href={`/stocks/${id}`}
      className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <span className="min-w-0 grow">
        <span className="block font-semibold wrap-anywhere">{name}</span>
        {isLow && (
          <span className="block text-sm wrap-anywhere text-muted">
            {[
              t(`categories.${category}`),
              t("thresholdOf", {
                quantity: showQuantity(lowStockThreshold, unit),
              }),
            ].join(" · ")}
          </span>
        )}
      </span>
      <span
        className={`shrink-0 font-semibold tabular-nums ${isLow ? "text-alert" : quantity === 0 ? "text-muted" : ""}`}
      >
        {showQuantity(quantity, unit)}
      </span>
    </Link>
  );
}
