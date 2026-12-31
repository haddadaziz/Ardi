"use client";

import { useTranslations } from "next-intl";
import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  type LabelProps,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  XAxis,
  YAxis,
} from "recharts";
import {
  COSTS,
  type CostKind,
  type Group,
  type Measure,
  type ResultRow,
} from "./types";
import { useDirhams } from "./use-dirhams";

/** Told apart by someone who does not see every colour, on the ground of the panel. */
const COLOURS = {
  gain: "#3f97d0",
  loss: "#d9693a",
  inputs: "#c08a1e",
  purchases: "#3f97d0",
  feed: "#c08a1e",
  care: "#2fa58a",
  labor: "#8f7ae0",
  water: "#3f97d0",
};
const ROW_HEIGHT = 40;
/** The amounts are written past the end of the bars. */
const AMOUNT_WIDTH = 64;
const NAME_LENGTH = 15;

const shorten = (name: string) =>
  name.length > NAME_LENGTH ? `${name.slice(0, NAME_LENGTH - 1)}…` : name;

/** One bar for each parcel, crop or herd. The table below gives the same numbers. */
export default function ResultChart(props: {
  rows: ResultRow[];
  group: Group;
  measure: Measure;
}) {
  const { group, measure } = props;
  const t = useTranslations("Profitability");
  const { showNumber } = useDirhams();
  const isCosts = measure === "costs";
  const kinds = COSTS[group];
  const rows = props.rows
    .toSorted((a, b) =>
      measure === "margin"
        ? b.margin - a.margin
        : isCosts
          ? b.cost - a.cost
          : b.waterM3 - a.waterM3,
    )
    .filter(({ waterM3 }) => measure !== "water" || waterM3 > 0);
  if (rows.length === 0) {
    return <p className="py-6 text-muted">{t("noWater")}</p>;
  }

  const hasLoss = measure === "margin" && rows.some(({ margin }) => margin < 0);

  return (
    <figure>
      <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        {t(`captions.${measure}`)}
        {isCosts &&
          kinds.map((key) => (
            <span key={key} className="flex items-center gap-1.5">
              <Key colour={COLOURS[key]} />
              {t(key)}
            </span>
          ))}
      </figcaption>
      <div dir="ltr" className="mt-2">
        <ResponsiveContainer width="100%" height={rows.length * ROW_HEIGHT}>
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ left: 0, right: 0, top: 0, bottom: 0 }}
            barSize={18}
          >
            <XAxis
              type="number"
              hide
              domain={[
                (min: number) => Math.min(0, min),
                (max: number) => Math.max(0, max),
              ]}
              padding={{
                left: hasLoss ? AMOUNT_WIDTH : 0,
                right: AMOUNT_WIDTH,
              }}
            />
            <YAxis
              type="category"
              dataKey="key"
              width={118}
              axisLine={false}
              tickLine={false}
              tick={{ fill: "var(--color-ink)", fontSize: 14 }}
              tickFormatter={(key: string) =>
                shorten(rows.find((row) => row.key === key)?.name ?? "")
              }
            />
            <Tooltip
              cursor={{ fill: "var(--color-surface)", stroke: "none" }}
              isAnimationActive={false}
              content={(tooltip) => (
                <Detail {...tooltip} group={group} measure={measure} />
              )}
            />
            {measure === "margin" && (
              <Bar dataKey="margin" radius={4} isAnimationActive={false}>
                {rows.map(({ key, margin }) => (
                  <Cell
                    key={key}
                    fill={margin < 0 ? COLOURS.loss : COLOURS.gain}
                  />
                ))}
                <LabelList
                  dataKey="margin"
                  content={(label) => <Amount {...label} show={showNumber} />}
                />
              </Bar>
            )}
            {isCosts &&
              kinds.map((kind) => (
                <Bar
                  key={kind}
                  dataKey={({ costs }: ResultRow) => costs[kind] ?? 0}
                  stackId="cost"
                  fill={COLOURS[kind]}
                  stroke="var(--color-ground)"
                  isAnimationActive={false}
                >
                  {/* On the last part that has a width: the others are not drawn. */}
                  <LabelList
                    dataKey="cost"
                    content={(label) =>
                      lastCostOf(rows[Number(label.index)], kinds) === kind && (
                        <Amount {...label} show={showNumber} />
                      )
                    }
                  />
                </Bar>
              ))}
            {measure === "water" && (
              <Bar
                dataKey="waterM3"
                fill={COLOURS.water}
                radius={[0, 4, 4, 0]}
                isAnimationActive={false}
              >
                <LabelList
                  dataKey="waterM3"
                  content={(label) => <Amount {...label} show={showNumber} />}
                />
              </Bar>
            )}
            <ReferenceLine x={0} stroke="var(--color-field)" />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

const lastCostOf = ({ costs }: ResultRow, kinds: CostKind[]) =>
  kinds.findLast((kind) => costs[kind]);

const Key = ({ colour }: { colour: string }) => (
  <span
    aria-hidden="true"
    className="size-2.5 rounded-xs"
    style={{ background: colour }}
  />
);

/** Written past the end of the bar, on the left of a loss. */
function Amount(props: LabelProps & { show: (amount: number) => string }) {
  const [x, y, width, height] = [
    props.x,
    props.y,
    props.width,
    props.height,
  ].map(Number);
  const value = Number(props.value);
  const isLoss = value < 0;
  const end = isLoss ? Math.min(x, x + width) - 6 : Math.max(x, x + width) + 6;
  return (
    <text
      x={end}
      y={y + height / 2}
      dy="0.35em"
      textAnchor={isLoss ? "end" : "start"}
      className="fill-ink text-sm font-semibold tabular-nums"
    >
      {props.show(value)}
    </text>
  );
}

function Detail({
  active,
  payload,
  group,
  measure,
}: Partial<TooltipContentProps> & { group: Group; measure: Measure }) {
  const t = useTranslations("Profitability");
  const { showDirhams, showWater } = useDirhams();
  const row = payload?.[0]?.payload as ResultRow | undefined;
  if (!active || !row) return null;
  const lines =
    measure === "water"
      ? [[t("water"), showWater(row.waterM3)]]
      : [
          [t("revenue"), showDirhams(row.revenue)],
          ...COSTS[group].map((kind) => [
            t(kind),
            showDirhams(row.costs[kind] ?? 0),
          ]),
          [t("columns.margin"), showDirhams(row.margin)],
        ];
  return (
    <div className="rounded-xl border border-line bg-ground px-3 py-2 text-sm shadow-xl shadow-black/40">
      <p className="font-semibold">{row.name}</p>
      <p className="text-muted">{row.detail}</p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4">
        {lines.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-end font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
