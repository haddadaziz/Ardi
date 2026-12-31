"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { alertStyle } from "@/components/animal-health/parts";
import { useYield } from "@/components/herd-production/parts";
import { Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { DayMark } from "@/components/tasks/parts";
import { useAnimalProductName } from "@/components/traceability/use-product-name";
import { buttonStyle } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import type { AnimalLot, Dar } from "@/lib/api";

/** Eggs are sold by the tray. */
export const TRAY = 30;

export function MissingAnimalLot() {
  const t = useTranslations("AnimalLots");
  return (
    <div className="animate-rise space-y-4 px-5">
      <PageHeading title={t("missing")} subtitle={t("missingHint")} />
      <Link href="/elevage/lots" className={buttonStyle("outline")}>
        {t("back")}
      </Link>
    </div>
  );
}

/** The product of a lot, with the name of its herd. */
export function useLotOrigin() {
  const { herds } = useFarmMap();
  const productName = useAnimalProductName();
  return ({ herdId, type }: Pick<AnimalLot, "herdId" | "type">) => {
    const herd = herds.find(({ id }) => id === herdId);
    return {
      herd,
      product: herd ? productName(type, herd.species) : "",
    };
  };
}

/** An egg costs a few centimes more or less: the third decimal is shown. */
export function useUnitPrice(type: AnimalLot["type"]) {
  const t = useTranslations("AnimalLots");
  const format = useFormatter();
  return (price: number) =>
    t(`prices.${type}`, {
      amount: format.number(price, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 3,
      }),
    });
}

/** On a lot declared before its care was written down. */
export function BrokenWithdrawalNotice({ care }: { care: Dar }) {
  const t = useTranslations("AnimalLots");
  const showDay = useShowDay();
  const { taskId, title, treatedOn, endDate } = care;
  return (
    <div className={alertStyle}>
      <p>
        {t("broken", {
          title,
          treatedOn: showDay(treatedOn),
          endDate: showDay(endDate),
        })}
      </p>
      <Link
        href={`/interventions/${taskId}`}
        className="-mb-2 inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
      >
        {t("seeCare")}
      </Link>
    </div>
  );
}

/** Under the farming year in which they were sold. */
export function AnimalLots({ lots }: { lots: AnimalLot[] }) {
  const t = useTranslations("AnimalLots");
  return [...new Set(lots.map(({ season }) => season))].map((season) => (
    <section key={season}>
      <h2 className="px-3 pb-1 text-sm text-muted">
        {t("season", { season })}
      </h2>
      <AnimalLotRows lots={lots.filter((lot) => lot.season === season)} />
    </section>
  ));
}

export const AnimalLotRows = ({ lots }: { lots: AnimalLot[] }) => (
  <Rows
    rows={lots.map((lot) => (
      <li key={lot.id}>
        <LotRow lot={lot} />
      </li>
    ))}
  />
);

function LotRow({ lot }: { lot: AnimalLot }) {
  const t = useTranslations("AnimalLots");
  const { showAmount } = useYield(lot.type);
  const { herd, product } = useLotOrigin()(lot);
  const { user } = useFarmMap();
  const { id, lotCode, lastDay, brokenWithdrawal, qualityGrade } = lot;
  // The margin misses it: the manager must find it in the list.
  const isUnpriced = user.role === "MANAGER" && lot.value === null;
  return (
    <Link
      href={`/elevage/lots/${id}`}
      className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <DayMark day={lastDay} />
      <span className="min-w-0 grow">
        <span className="block truncate font-semibold">{product}</span>
        <span className="block text-sm text-muted">
          <Details parts={[herd?.name, lotCode]} />
        </span>
      </span>
      <span className="shrink-0 text-end">
        <span className="block font-semibold tabular-nums">
          {showAmount(lot.quantity)}
        </span>
        <span
          className={`block text-sm ${brokenWithdrawal ? "text-alert" : "text-muted"}`}
        >
          {brokenWithdrawal
            ? t("late")
            : isUnpriced
              ? t("unpriced")
              : t("grade", { grade: qualityGrade })}
        </span>
      </span>
    </Link>
  );
}
