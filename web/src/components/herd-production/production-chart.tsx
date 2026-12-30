"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { useShowDay } from "@/components/livestock/use-show-day";
import type { HerdProduction, ProductionDay } from "@/lib/api";
import { useYield } from "./parts";

const DAY = 86_400_000;
const SHOWN_DAYS = 30;

const before = (day: string, days: number) =>
  new Date(Date.parse(day) - days * DAY).toISOString().slice(0, 10);

/** The first round number above, so that the axis can be read. */
function roundUp(value: number) {
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 3, 4, 5, 6, 8, 10]
    .map((step) => step * power)
    .find((step) => step >= value)!;
}

/** What the herd gave each day of a month. The same days are written in the list below. */
export function ProductionChart(props: {
  production: HerdProduction;
  today: string;
}) {
  const { production, today } = props;
  const { type } = production;
  const t = useTranslations("Production");
  const format = useFormatter();
  const showDay = useShowDay();
  const { showAmount, showYield } = useYield(type);
  const [pointed, setPointed] = useState<string | null>(null);
  const days = Array.from({ length: SHOWN_DAYS }, (_, index) => {
    const date = before(today, SHOWN_DAYS - 1 - index);
    return { date, day: production.days.find((day) => day.date === date) };
  });
  const written = days.flatMap(({ day }) => day ?? []);
  const highest = Math.max(...written.map(({ quantity }) => quantity));
  if (written.length < 2 || highest <= 0) return null;
  const top = roundUp(highest);
  const shown =
    days.find(({ date }) => date === pointed)?.day ?? written.at(-1)!;
  const hasWithheld = written.some(({ withheld }) => withheld > 0);
  const label = (day: ProductionDay) =>
    [
      showAmount(day.quantity),
      day.perAnimal !== null && showYield(day.perAnimal),
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <figure className="space-y-2">
      <figcaption className="flex items-baseline justify-between gap-3 text-sm">
        <span className="text-muted">{showDay(shown.date)}</span>
        <span className="font-semibold tabular-nums">{label(shown)}</span>
      </figcaption>
      <div
        role="img"
        aria-label={t("chart", {
          count: written.length,
          low: showAmount(Math.min(...written.map(({ quantity }) => quantity))),
          high: showAmount(highest),
        })}
        className="grid grid-cols-[auto_1fr] gap-x-2 text-xs text-muted tabular-nums"
      >
        <div className="flex h-28 flex-col justify-between text-end leading-none">
          <span>{format.number(top)}</span>
          <span>{format.number(top / 2)}</span>
          <span>{format.number(0)}</span>
        </div>
        <div
          dir="ltr"
          onPointerLeave={() => setPointed(null)}
          className="relative flex h-28 items-stretch border-b border-field"
        >
          <span className="absolute inset-x-0 top-0 border-t border-line" />
          <span className="absolute inset-x-0 top-1/2 border-t border-line" />
          {days.map(({ date, day }) => (
            <span
              key={date}
              onPointerEnter={() => day && setPointed(date)}
              onPointerDown={() => day && setPointed(date)}
              className="relative flex flex-1 items-end px-px"
            >
              {day && (
                <span
                  data-withheld={day.withheld > 0}
                  data-aside={pointed !== null && pointed !== date}
                  style={{ height: `${(day.quantity / top) * 100}%` }}
                  className="w-full rounded-t-sm bg-lime transition-opacity duration-150 data-[aside=true]:opacity-45 data-[withheld=true]:bg-alert"
                />
              )}
            </span>
          ))}
        </div>
        <span />
        <div dir="ltr" className="flex justify-between pt-1">
          <span>{showDay(days[0].date)}</span>
          <span>{showDay(today)}</span>
        </div>
      </div>
      {hasWithheld && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <span aria-hidden="true" className="size-2.5 rounded-xs bg-alert" />
          {t("withheldDays")}
        </p>
      )}
    </figure>
  );
}
