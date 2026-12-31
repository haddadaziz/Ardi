"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import { COSTS, type Group, type ResultRow } from "./types";
import { useDirhams } from "./use-dirhams";

const numberStyle = "py-2.5 ps-3 text-end tabular-nums";
const wideOnly = "max-sm:hidden";

/** Two costs fit beside the others on a tablet, four only on a large screen. */
const shownCosts = {
  two: { each: wideOnly, total: "sm:hidden" },
  four: { each: "max-xl:hidden", total: "xl:hidden" },
};

/** Every number of the chart, and the cost of a kilo, a liter or an egg. */
export function ResultTable(props: {
  rows: ResultRow[];
  group: Group;
  /** The farming year is not over: what gave nothing can still be harvested. */
  isCurrent: boolean;
}) {
  const { rows, group, isCurrent } = props;
  const t = useTranslations("Profitability");
  const { showNumber, showPerUnit } = useDirhams();
  const { point } = useFarmMap();
  const kinds = COSTS[group];
  const { each, total } = shownCosts[kinds.length > 2 ? "four" : "two"];
  const showCost = ({ unitCost, unit, isGrowing }: ResultRow) =>
    unitCost !== null
      ? showPerUnit(unitCost, unit)
      : isGrowing && isCurrent
        ? t("toCome")
        : "—";
  const head = (label: string, visible = "") => (
    <th
      key={label}
      scope="col"
      className={`${numberStyle} ${visible} font-normal`}
    >
      {label}
    </th>
  );
  const unweighed = rows.filter(
    ({ unit, unitCost }) =>
      group === "herds" && unit === "MEAT" && unitCost === null,
  );
  return (
    <section>
      <h2 className="text-lg font-semibold">{t(`details.${group}`)}</h2>
      <table className="w-full text-sm sm:text-base">
        <caption className="pb-1 text-start text-sm text-pretty text-muted">
          {t(group === "herds" ? "herdHint" : "tableHint")}
        </caption>
        <thead className="border-b border-line text-sm text-muted">
          <tr>
            <th scope="col" className="py-2 text-start font-normal">
              {t(`columns.${group}`)}
            </th>
            {head(t("revenue"))}
            {head(t("costs"), total)}
            {kinds.map((kind) => head(t(`columns.${kind}`), each))}
            {head(t("columns.costPerUnit"), wideOnly)}
            {head(t("columns.margin"))}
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
                {row.href ? (
                  <Link
                    href={row.href}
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
              <td className={`${numberStyle} ${total}`}>
                {showNumber(row.cost)}
              </td>
              {kinds.map((kind) => (
                <td key={kind} className={`${numberStyle} ${each}`}>
                  {showNumber(row.costs[kind] ?? 0)}
                </td>
              ))}
              <td className={`${numberStyle} ${wideOnly} whitespace-nowrap`}>
                {showCost(row)}
              </td>
              <td
                className={`${numberStyle} font-semibold ${row.margin < 0 ? "text-alert" : ""}`}
              >
                {showNumber(row.margin)}
                <span className="block text-xs font-normal whitespace-nowrap text-muted sm:hidden">
                  {showCost(row)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {unweighed.length > 0 && (
        <p className="pt-2 text-sm text-pretty text-muted">
          {t("noWeight", {
            names: unweighed.map(({ name }) => name).join(", "),
          })}
        </p>
      )}
    </section>
  );
}

const Name = ({ row }: { row: ResultRow }) => (
  <>
    <span className="font-semibold wrap-anywhere">{row.name}</span>
    <span className="text-sm text-muted">{row.detail}</span>
  </>
);
