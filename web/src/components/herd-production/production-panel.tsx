"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Missing, Rows } from "@/components/livestock/parts";
import { AnimalLotRows } from "@/components/animal-lots/parts";
import { WithdrawalNotice } from "@/components/animal-health/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { DayMark } from "@/components/tasks/parts";
import { buttonStyle } from "@/components/ui/button";
import type {
  AnimalLot,
  AverageYield,
  HerdProduction,
  ProductionDay,
} from "@/lib/api";
import { Figure, useYield } from "./parts";
import { ProductionChart } from "./production-chart";

type ProductionPanelProps = {
  herdId: string;
  production: HerdProduction | null;
  lots: AnimalLot[];
  today: string;
};

/** The milk or the eggs of a herd, day after day. */
export function ProductionPanel(props: ProductionPanelProps) {
  const { herdId, production, lots, today } = props;
  const t = useTranslations("Production");
  const tLots = useTranslations("AnimalLots");
  const { herds, health } = useFarmMap();
  const herd = herds.find(({ id }) => id === herdId);
  if (!herd || !production) return <Missing what="herd" />;
  const { type, days } = production;
  const page = `/elevage/troupeaux/${herdId}`;
  const withdrawals = health
    .find((one) => one.herdId === herdId)
    ?.withdrawals.filter(({ product }) => product === type);
  const isWritten = days.some(({ date }) => date === today);

  return (
    <article className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t(`titles.${type}`)}
        subtitle={herd.name}
        exit={page}
        exitLabel={t("back")}
      />
      <WithdrawalNotice withdrawals={withdrawals ?? []} />
      {days.length === 0 && (
        <p className="text-pretty text-muted">{t(`empty.${type}`)}</p>
      )}
      <Averages production={production} />
      <ProductionChart production={production} today={today} />
      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`${page}/production/saisir`}
          className={buttonStyle(isWritten ? "outline" : "primary")}
        >
          {t(isWritten ? `correct.${type}` : `add.${type}`)}
        </Link>
        <Link
          href={`${page}/production/lot`}
          className={buttonStyle(isWritten ? "primary" : "outline")}
        >
          {tLots("declare")}
        </Link>
      </div>
      {lots.length > 0 && (
        <section className="-mx-3">
          <h2 className="px-3 text-sm text-muted">{tLots("ofHerd")}</h2>
          <AnimalLotRows lots={lots} />
        </section>
      )}
      {days.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">{t("days")}</h2>
          <Rows
            rows={days.map((day) => (
              <li key={day.date}>
                <Day day={day} type={type} herdId={herdId} />
              </li>
            ))}
          />
        </section>
      )}
    </article>
  );
}

function Averages({ production }: { production: HerdProduction }) {
  const { type, week, weekBefore } = production;
  const t = useTranslations("Production");
  const format = useFormatter();
  const { showAmount, showRate } = useYield(type);
  if (!week) return null;
  const change = (key: keyof AverageYield) =>
    weekBefore && weekBefore[key] > 0
      ? t("change", {
          change: format.number(week[key] / weekBefore[key] - 1, {
            style: "percent",
            maximumFractionDigits: 0,
            signDisplay: "exceptZero",
          }),
        })
      : t("week");
  return (
    <div className="grid grid-cols-2 gap-3">
      <Figure
        label={t(`perAnimal.${type}`)}
        value={showRate(week.perAnimal)}
        hint={change("perAnimal")}
      />
      <Figure
        label={t("perDay")}
        value={showAmount(week.quantityPerDay)}
        hint={change("quantityPerDay")}
      />
    </div>
  );
}

function Day(props: {
  day: ProductionDay;
  type: HerdProduction["type"];
  herdId: string;
}) {
  const { day, type, herdId } = props;
  const t = useTranslations("Production");
  const { showAmount, showYield } = useYield(type);
  const { date, quantity, perAnimal, brokenEggs, withheld, animalCount } = day;
  return (
    <Link
      href={`/elevage/troupeaux/${herdId}/production/saisir?date=${date}`}
      className="-mx-3 flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <DayMark day={date} />
      <span className="min-w-0 grow">
        <span className="block font-semibold tabular-nums">
          {showAmount(quantity)}
        </span>
        <span className="block text-sm text-muted">
          {[
            perAnimal !== null && showYield(perAnimal),
            type === "MILK" && t("milked", { count: animalCount }),
            Boolean(brokenEggs) && t("broken", { count: brokenEggs! }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {withheld > 0 && (
          <span className="block text-sm text-alert">
            {t("withheld", { amount: showAmount(withheld) })}
          </span>
        )}
      </span>
    </Link>
  );
}
