"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { useCropName } from "@/components/parcels/use-crop-name";
import type { Profitability } from "@/lib/api";
import { OtherCosts } from "./other-costs";
import { ResultTable } from "./result-table";
import { Toggle } from "./toggle";
import type { ResultRow } from "./types";
import { useDirhams } from "./use-dirhams";

/** Loaded apart: the other pages do without the code of the charts. */
const ResultChart = dynamic(() => import("./result-chart"), {
  ssr: false,
  loading: () => <div className="h-72" />,
});

const GROUPS = ["parcels", "crops"] as const;
const MEASURES = ["margin", "costs", "water"] as const;

/** What each parcel and each crop cost and earned, in one farming year. */
export function ProfitabilityPanel({ result }: { result: Profitability }) {
  const t = useTranslations("Profitability");
  const { total, season, seasons } = result;
  const [group, setGroup] = useState<(typeof GROUPS)[number]>("parcels");
  const [measure, setMeasure] = useState<(typeof MEASURES)[number]>("margin");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();
  const rows = useRows(result, group);
  const isCurrent = season === seasons[0];
  const growing = isCurrent
    ? rows.filter(({ harvestedKg }) => harvestedKg === 0)
    : [];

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
        {rows.length === 0 ? (
          <p className="text-pretty text-muted">{t("empty")}</p>
        ) : (
          <>
            <Summary total={total} />
            {total.unpricedLots > 0 && (
              <p className="rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty">
                {t("unpriced", { count: total.unpricedLots })}{" "}
                <Link
                  href="/recoltes"
                  className="font-semibold underline-offset-4 hover:underline"
                >
                  {t("seeLots")}
                </Link>
              </p>
            )}
            <section className="space-y-3">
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
                  options={MEASURES.map((key) => [key, t(`measures.${key}`)])}
                />
              </div>
              <ResultChart rows={rows} measure={measure} />
              {measure === "margin" && growing.length > 0 && (
                <p className="text-sm text-pretty text-muted">
                  {t("growing", {
                    count: growing.length,
                    names: growing.map(({ name }) => name).join(", "),
                  })}
                </p>
              )}
            </section>
            <ResultTable rows={rows} group={group} isCurrent={isCurrent} />
          </>
        )}
        <OtherCosts costs={result.otherCosts} />
      </div>
    </article>
  );
}

function useRows(
  { parcels, crops }: Profitability,
  group: (typeof GROUPS)[number],
): ResultRow[] {
  const t = useTranslations("Profitability");
  const cropName = useCropName();
  const map = useFarmMap();
  const parcelName = (id: string) =>
    map.parcels.find((parcel) => parcel.id === id)?.name ?? "";
  return group === "parcels"
    ? parcels.map(({ parcelId, cropCodes, ...totals }) => ({
        ...totals,
        key: parcelId,
        parcelId,
        name: parcelName(parcelId),
        detail: cropCodes.map(cropName).join(", ") || t("bare"),
      }))
    : crops.map(({ cropCode, parcelIds, ...totals }) => ({
        ...totals,
        key: cropCode ?? "",
        parcelId: null,
        name: cropCode ? cropName(cropCode) : t("bare"),
        detail: parcelIds.map(parcelName).join(", "),
      }));
}

function Summary({ total }: { total: Profitability["total"] }) {
  const t = useTranslations("Profitability");
  const { showDirhams, showPerKg, showWater } = useDirhams();
  const { margin, revenue, estimatedRevenue, costPerKg } = total;
  return (
    <section className="space-y-4 rounded-2xl bg-surface p-4">
      <div>
        <h2 className="text-muted">{t("margin")}</h2>
        <p
          className={`text-5xl font-bold tracking-tight rtl:tracking-normal ${margin < 0 ? "text-alert" : "text-lime"}`}
        >
          {showDirhams(margin)}
        </p>
        <p className="mt-1 text-sm text-pretty text-muted">{t("formula")}</p>
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
        <Tile label={t("revenue")} value={showDirhams(revenue)}>
          {estimatedRevenue > 0 &&
            t("estimated", { amount: showDirhams(estimatedRevenue) })}
        </Tile>
        <Tile label={t("inputs")} value={showDirhams(total.inputCost)} />
        <Tile label={t("labor")} value={showDirhams(total.laborCost)} />
        <Tile
          label={t("costPerKg")}
          value={costPerKg === null ? "—" : showPerKg(costPerKg)}
        >
          {costPerKg !== null && t("harvestedOnly")}
        </Tile>
        <Tile label={t("water")} value={showWater(total.waterM3)} />
      </dl>
    </section>
  );
}

function Tile(props: { label: string; value: string; children?: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{props.label}</dt>
      <dd className="font-semibold whitespace-nowrap">{props.value}</dd>
      {props.children && (
        <dd className="text-sm text-pretty text-muted">{props.children}</dd>
      )}
    </div>
  );
}
