"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { useCropName } from "@/components/parcels/use-crop-name";
import type { Profitability, ProfitTotals } from "@/lib/api";
import { OtherCosts } from "./other-costs";
import { ResultTable } from "./result-table";
import { Toggle } from "./toggle";
import type { Group, ResultRow } from "./types";
import { useDirhams } from "./use-dirhams";

/** Loaded apart: the other pages do without the code of the charts. */
const ResultChart = dynamic(() => import("./result-chart"), {
  ssr: false,
  loading: () => <div className="h-72" />,
});

const GROUPS = ["parcels", "crops", "herds"] as const;
const MEASURES = ["margin", "costs", "water"] as const;

/** What each parcel, crop and herd cost and earned, in one farming year. */
export function ProfitabilityPanel({ result }: { result: Profitability }) {
  const t = useTranslations("Profitability");
  const { season, seasons, crops, herds } = result;
  const [group, setGroup] = useState<Group>(
    crops.length === 0 && herds.length > 0 ? "herds" : "parcels",
  );
  const [chosen, setMeasure] = useState<(typeof MEASURES)[number]>("margin");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const rows = useRows(result, group);
  // The water of the herds is not written down.
  const measures = MEASURES.filter(
    (measure) => measure !== "water" || group !== "herds",
  );
  const measure = measures.includes(chosen) ? chosen : "margin";
  const isCurrent = season === seasons[0];
  const growing = isCurrent ? rows.filter(({ isGrowing }) => isGrowing) : [];

  return (
    <article className="wide-panel animate-rise space-y-5 px-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <PageHeading title={t("title")} subtitle={t("subtitle")} />
        <label className="flex items-center gap-2 text-muted">
          {t("season")}
          <select
            value={season}
            onChange={({ target }) =>
              startTransition(() =>
                router.push(`/rentabilite?campagne=${target.value}`),
              )
            }
            className="h-11 cursor-pointer rounded-xl border border-field bg-surface px-3 font-semibold text-ink"
          >
            {/* An address can ask for a year in which nothing happened. */}
            {[...new Set([...seasons, season])].map((one) => (
              <option key={one}>{one}</option>
            ))}
          </select>
        </label>
      </div>

      <div
        aria-busy={isPending}
        className="space-y-5 transition-opacity duration-200 aria-busy:opacity-50"
      >
        {crops.length === 0 && herds.length === 0 ? (
          <p className="text-pretty text-muted">{t("empty")}</p>
        ) : (
          <>
            <FarmMargin result={result} />
            <Unpriced result={result} />
            <section className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Toggle
                  label={t("groupBy")}
                  value={group}
                  onChange={setGroup}
                  options={GROUPS.map((key) => [key, t(`groups.${key}`)])}
                />
                <Toggle
                  label={t("measure")}
                  value={measure}
                  onChange={setMeasure}
                  options={measures.map((key) => [key, t(`measures.${key}`)])}
                />
              </div>
              {rows.length === 0 ? (
                <p className="text-pretty text-muted">
                  {t(`emptyGroup.${group === "herds" ? "herds" : "crops"}`)}
                </p>
              ) : (
                <>
                  {group === "herds" ? (
                    <HerdTiles total={result.livestock} />
                  ) : (
                    <CropTiles total={result.total} />
                  )}
                  <ResultChart rows={rows} group={group} measure={measure} />
                </>
              )}
              {measure === "margin" && growing.length > 0 && (
                <p className="text-sm text-pretty text-muted">
                  {t(group === "herds" ? "unsold" : "growing", {
                    count: growing.length,
                    names: growing.map(({ name }) => name).join(", "),
                  })}
                </p>
              )}
            </section>
            {rows.length > 0 && (
              <ResultTable rows={rows} group={group} isCurrent={isCurrent} />
            )}
          </>
        )}
        <OtherCosts costs={result.otherCosts} />
      </div>
    </article>
  );
}

function useRows(result: Profitability, group: Group): ResultRow[] {
  const t = useTranslations("Profitability");
  const tLivestock = useTranslations("Livestock");
  const cropName = useCropName();
  const map = useFarmMap();
  const parcelName = (id: string) =>
    map.parcels.find((parcel) => parcel.id === id)?.name ?? "";
  const numbersOf = (totals: ProfitTotals) => ({
    revenue: totals.revenue,
    costs: { inputs: totals.inputCost, labor: totals.laborCost },
    cost: totals.inputCost + totals.laborCost,
    margin: totals.margin,
    waterM3: totals.waterM3,
    unitCost: totals.costPerKg,
    unit: "MEAT" as const,
    isGrowing: totals.harvestedKg === 0,
  });
  if (group === "parcels") {
    return result.parcels.map(({ parcelId, cropCodes, ...totals }) => ({
      ...numbersOf(totals),
      key: parcelId,
      parcelId,
      href: `/parcelles/${parcelId}`,
      name: parcelName(parcelId),
      detail: cropCodes.map(cropName).join(", ") || t("bare"),
    }));
  }
  if (group === "crops") {
    return result.crops.map(({ cropCode, parcelIds, ...totals }) => ({
      ...numbersOf(totals),
      key: cropCode ?? "",
      parcelId: null,
      href: null,
      name: cropCode ? cropName(cropCode) : t("bare"),
      detail: parcelIds.map(parcelName).join(", "),
    }));
  }
  return result.herds.map((totals) => {
    const { herdId, purchaseCost, feedCost, careCost, laborCost } = totals;
    const herd = map.herds.find(({ id }) => id === herdId);
    return {
      key: herdId,
      parcelId: null,
      href: `/elevage/troupeaux/${herdId}`,
      name: herd?.name ?? "",
      detail: herd ? tLivestock(`species.${herd.species}`) : "",
      revenue: totals.revenue,
      costs: {
        purchases: purchaseCost,
        feed: feedCost,
        care: careCost,
        labor: laborCost,
      },
      cost: purchaseCost + feedCost + careCost + laborCost,
      margin: totals.margin,
      waterM3: 0,
      unitCost: totals.costPerUnit,
      unit: totals.product,
      isGrowing: totals.revenue === 0,
    };
  });
}

/** What the farm earned, and the part of each activity when it has both. */
function FarmMargin({ result }: { result: Profitability }) {
  const t = useTranslations("Profitability");
  const format = useFormatter();
  const { showDirhams } = useDirhams();
  const { total, livestock, crops, herds } = result;
  const margin = total.margin + livestock.margin;
  const hasBoth = crops.length > 0 && herds.length > 0;
  // A share of a loss means nothing.
  const canShare = total.margin > 0 && livestock.margin > 0;
  return (
    <section className="space-y-4 rounded-2xl bg-surface p-4">
      <div>
        <h2 className="text-muted">
          {t(
            hasBoth
              ? "margin"
              : herds.length > 0
                ? "marginOf.livestock"
                : "marginOf.crops",
          )}
        </h2>
        <p
          className={`text-5xl font-bold tracking-tight rtl:tracking-normal ${margin < 0 ? "text-alert" : "text-lime"}`}
        >
          {showDirhams(margin)}
        </p>
        <p className="mt-1 text-sm text-pretty text-muted">{t("formula")}</p>
      </div>
      {hasBoth && (
        <dl className="grid grid-cols-2 gap-x-4">
          {(
            [
              ["crops", total.margin],
              ["livestock", livestock.margin],
            ] as const
          ).map(([key, amount]) => (
            <Tile
              key={key}
              label={t(`activities.${key}`)}
              value={showDirhams(amount)}
              isLoss={amount < 0}
            >
              {canShare &&
                format.number(amount / margin, {
                  style: "percent",
                  maximumFractionDigits: 0,
                })}
            </Tile>
          ))}
        </dl>
      )}
    </section>
  );
}

/** What the margin misses, with the way to complete it. */
function Unpriced({ result }: { result: Profitability }) {
  const t = useTranslations("Profitability");
  const { total, livestock, herds, unpricedWorks } = result;
  const herd = herds.find(({ unpricedMovements }) => unpricedMovements > 0);
  const lines = [
    total.unpricedLots > 0 && {
      text: t("unpriced", { count: total.unpricedLots }),
      href: "/recoltes",
      link: t("seeLots"),
    },
    livestock.unpricedLots > 0 && {
      text: t("unpricedAnimalLots", { count: livestock.unpricedLots }),
      href: "/elevage/lots",
      link: t("seeAnimalLots"),
    },
    herd && {
      text: t("unpricedMovements", { count: livestock.unpricedMovements }),
      href: `/elevage/troupeaux/${herd.herdId}`,
      link: t("seeHerd"),
    },
    // One at a time: the next one takes its place once this one has its price.
    unpricedWorks.length > 0 && {
      text: t("unpricedWorks", { count: unpricedWorks.length }),
      href: `/interventions/${unpricedWorks[0].taskId}/main-d-oeuvre`,
      link: t("priceWork", { title: unpricedWorks[0].title }),
    },
  ].filter((line) => typeof line === "object");
  if (lines.length === 0) return null;
  return (
    <ul className="space-y-1.5 rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty">
      {lines.map(({ text, href, link }) => (
        <li key={href}>
          {text}{" "}
          <Link
            href={href}
            className="py-3 font-semibold underline-offset-4 hover:underline"
          >
            {link}
          </Link>
        </li>
      ))}
    </ul>
  );
}

const tilesStyle =
  "grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 xl:grid-cols-5";

function CropTiles({ total }: { total: Profitability["total"] }) {
  const t = useTranslations("Profitability");
  const { showDirhams, showPerUnit, showWater } = useDirhams();
  const { costPerKg } = total;
  return (
    <dl className={tilesStyle}>
      <RevenueTile total={total} kept="feed" />
      <Tile label={t("inputs")} value={showDirhams(total.inputCost)} />
      <Tile label={t("labor")} value={showDirhams(total.laborCost)} />
      <Tile
        label={t("costPerKg")}
        value={costPerKg === null ? "—" : showPerUnit(costPerKg, "MEAT")}
      >
        {costPerKg !== null && t("harvestedOnly")}
      </Tile>
      <Tile label={t("water")} value={showWater(total.waterM3)} />
    </dl>
  );
}

function HerdTiles({ total }: { total: Profitability["livestock"] }) {
  const t = useTranslations("Profitability");
  const { showDirhams } = useDirhams();
  return (
    <dl className={tilesStyle}>
      <RevenueTile total={total} kept="manure" />
      <Tile label={t("purchases")} value={showDirhams(total.purchaseCost)} />
      <Tile label={t("feed")} value={showDirhams(total.feedCost)} />
      <Tile label={t("care")} value={showDirhams(total.careCost)} />
      <Tile label={t("labor")} value={showDirhams(total.laborCost)} />
    </dl>
  );
}

function RevenueTile(props: {
  total: { revenue: number; estimatedRevenue: number; stockedRevenue: number };
  /** What the farm keeps for itself. */
  kept: "feed" | "manure";
}) {
  const { revenue, estimatedRevenue, stockedRevenue } = props.total;
  const t = useTranslations("Profitability");
  const { showDirhams } = useDirhams();
  const parts = [
    estimatedRevenue > 0 &&
      t("estimated", { amount: showDirhams(estimatedRevenue) }),
    stockedRevenue > 0 &&
      t(`kept.${props.kept}`, { amount: showDirhams(stockedRevenue) }),
  ].filter((part) => part !== false);
  return (
    <Tile label={t("revenue")} value={showDirhams(revenue)}>
      {parts.length > 0 &&
        parts.map((part) => (
          <span key={part} className="block">
            {part}
          </span>
        ))}
    </Tile>
  );
}

function Tile(props: {
  label: string;
  value: string;
  isLoss?: boolean;
  children?: ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-muted">{props.label}</dt>
      <dd
        className={`font-semibold whitespace-nowrap ${props.isLoss ? "text-alert" : ""}`}
      >
        {props.value}
      </dd>
      {props.children && (
        <dd className="text-sm text-pretty text-muted">{props.children}</dd>
      )}
    </div>
  );
}
