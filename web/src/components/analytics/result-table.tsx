"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import type { ResultRow } from "./types";
import { useDirhams } from "./use-dirhams";

const numberStyle = "py-2.5 ps-3 text-end tabular-nums";
/** A phone shows the two costs as one. */
const wideOnly = "max-sm:hidden";
const phoneOnly = "sm:hidden";

/** Every number of the chart, and the cost of a kilo. */
export function ResultTable(props: {
  rows: ResultRow[];
  group: "parcels" | "crops";
  /** The farming year is not over: what gave nothing can still be harvested. */
  isCurrent: boolean;
}) {
  const { rows, group, isCurrent } = props;
  const t = useTranslations("Profitability");
  const { showNumber, showCostPerKg } = useDirhams();
  const { point } = useFarmMap();
  const showKilo = ({ costPerKg }: ResultRow) =>
    costPerKg !== null
      ? showCostPerKg(costPerKg)
      : isCurrent
        ? t("toCome")
        : "—";
  return (
    <section>
      <h2 className="text-lg font-semibold">{t(`details.${group}`)}</h2>
      <table className="w-full text-sm sm:text-base">
        <caption className="pb-1 text-start text-sm text-pretty text-muted">
          {t("tableHint")}
        </caption>
        <thead className="border-b border-line text-sm text-muted">
          <tr>
            <th scope="col" className="py-2 text-start font-normal">
              {t(`columns.${group}`)}
            </th>
            <th scope="col" className={`${numberStyle} font-normal`}>
              {t("revenue")}
            </th>
            <th
              scope="col"
              className={`${numberStyle} ${phoneOnly} font-normal`}
            >
              {t("costs")}
            </th>
            <th scope="col" className={`${numberStyle} ${wideOnly} font-normal`}>
              {t("inputs")}
            </th>
            <th scope="col" className={`${numberStyle} ${wideOnly} font-normal`}>
              {t("labor")}
            </th>
            <th scope="col" className={`${numberStyle} ${wideOnly} font-normal`}>
              {t("columns.costPerKg")}
            </th>
            <th scope="col" className={`${numberStyle} font-normal`}>
              {t("columns.margin")}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr
              key={row.key}
              onPointerEnter={({ pointerType }) =>
                pointerType === "mouse" && point(row.parcelId)
              }
              onPointerLeave={() => point(null)}
            >
              <th scope="row" className="py-1 text-start font-normal">
                {row.parcelId ? (
                  <Link
                    href={`/parcelles/${row.parcelId}`}
                    className="flex min-h-11 flex-col justify-center underline-offset-4 hover:underline"
                  >
                    <Name row={row} />
                  </Link>
                ) : (
                  <span className="flex min-h-11 flex-col justify-center">
                    <Name row={row} />
                  </span>
                )}
              </th>
              <td className={numberStyle}>{showNumber(row.revenue)}</td>
              <td className={`${numberStyle} ${phoneOnly}`}>
                {showNumber(row.inputCost + row.laborCost)}
              </td>
              <td className={`${numberStyle} ${wideOnly}`}>
                {showNumber(row.inputCost)}
              </td>
              <td className={`${numberStyle} ${wideOnly}`}>
                {showNumber(row.laborCost)}
              </td>
              <td className={`${numberStyle} ${wideOnly}`}>{showKilo(row)}</td>
              <td
                className={`${numberStyle} font-semibold ${row.margin < 0 ? "text-alert" : ""}`}
              >
                {showNumber(row.margin)}
                <span
                  className={`${phoneOnly} block text-xs font-normal text-muted`}
                >
                  {row.costPerKg === null
                    ? showKilo(row)
                    : t("perKg", { amount: showKilo(row) })}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

const Name = ({ row }: { row: ResultRow }) => (
  <>
    <span className="font-semibold wrap-anywhere">{row.name}</span>
    <span className="text-sm text-muted">{row.detail}</span>
  </>
);
