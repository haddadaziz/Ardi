"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { alertStyle } from "@/components/animal-health/parts";
import { Missing, Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { useAmounts } from "@/components/stock/use-amounts";
import { DayMark } from "@/components/tasks/parts";
import { buttonStyle } from "@/components/ui/button";
import type { HerdFeeding } from "@/lib/api";
import { Figure, useShare } from "./parts";

/** Below, the next order must leave now. */
const SHORT_DAYS = 7;

type FeedingPanelProps = {
  herdId: string;
  feeding: HerdFeeding | null;
  today: string;
};

/** What a herd eats, what is left of it, and what was given out. */
export function FeedingPanel({ herdId, feeding, today }: FeedingPanelProps) {
  const t = useTranslations("Feeding");
  const showDay = useShowDay();
  const showShare = useShare();
  const { showQuantity, showMoney } = useAmounts();
  const { herds, user } = useFarmMap();
  const herd = herds.find(({ id }) => id === herdId);
  if (!herd || !feeding) return <Missing what="herd" />;
  const { ration, fedUntil, dailyCost, monthCost, distributions } = feeding;
  const { headcount } = herd;
  const isManager = user.role === "MANAGER";
  const isHungry =
    ration.length > 0 && headcount > 0 && (!fedUntil || fedUntil < today);
  const page = `/elevage/troupeaux/${herdId}`;

  return (
    <article className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={herd.name}
        exit={page}
        exitLabel={t("back")}
      />
      {isHungry ? (
        <div role="status" className={alertStyle}>
          <p className="text-base font-semibold text-alert">{t("hungry")}</p>
          {fedUntil && <p>{t("fedUntil", { day: showDay(fedUntil) })}</p>}
        </div>
      ) : (
        fedUntil &&
        fedUntil >= today && (
          <p className="font-semibold text-lime">
            {t("fedUntil", { day: showDay(fedUntil) })}
          </p>
        )
      )}
      <section>
        <h2 className="text-sm text-muted">{t("ration")}</h2>
        {ration.length === 0 ? (
          <p className="py-1 text-pretty">
            {t(isManager ? "noRation" : "noRationTechnician")}
          </p>
        ) : (
          <ul className="divide-y divide-line">
            {ration.map((line) => {
              const { itemId, name, unit, quantityPerDay, inStock } = line;
              const { daysLeft, isArchived } = line;
              const isShort = daysLeft !== null && daysLeft < SHORT_DAYS;
              return (
                <li
                  key={itemId}
                  className="flex items-baseline justify-between gap-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="font-semibold wrap-anywhere">{name}</p>
                    <p
                      className={`text-sm ${isShort || isArchived ? "text-alert" : "text-muted"}`}
                    >
                      {isArchived
                        ? t("archived")
                        : [
                            t("inStock", {
                              quantity: showQuantity(inStock, unit),
                            }),
                            daysLeft !== null &&
                              t("daysLeft", { count: daysLeft }),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                    </p>
                  </div>
                  <p className="shrink-0 text-end tabular-nums">
                    <span className="block font-semibold">
                      {t("perDay", {
                        quantity: showQuantity(quantityPerDay, unit),
                      })}
                    </span>
                    {headcount > 0 && (
                      <span className="block text-sm text-muted">
                        {t("perAnimal", {
                          quantity: showShare(quantityPerDay / headcount, unit),
                        })}
                      </span>
                    )}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {(dailyCost !== null || Boolean(monthCost)) && (
        <div className="grid grid-cols-2 gap-3">
          {dailyCost !== null && (
            <Figure
              label={t("dailyCost")}
              value={showMoney(dailyCost)}
              hint={
                headcount > 0 &&
                t("costPerAnimal", { cost: showMoney(dailyCost / headcount) })
              }
            />
          )}
          {monthCost !== null && (
            <Figure
              label={t("monthCost")}
              value={showMoney(monthCost)}
              hint={t("monthHint")}
            />
          )}
        </div>
      )}
      <div className={isManager ? "grid grid-cols-[2fr_3fr] gap-3" : ""}>
        {isManager && (
          <Link
            href={`${page}/alimentation/ration`}
            className={buttonStyle(ration.length > 0 ? "outline" : "primary")}
          >
            {t(ration.length > 0 ? "editRation" : "addRation")}
          </Link>
        )}
        <Link
          href={`${page}/alimentation/distribuer`}
          className={buttonStyle(
            ration.length > 0 || !isManager ? "primary" : "outline",
          )}
        >
          {t("give")}
        </Link>
      </div>
      {distributions.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">{t("distributions")}</h2>
          <Rows
            rows={distributions.map((one) => (
              <li key={one.taskId}>
                <Link
                  href={`/interventions/${one.taskId}`}
                  className="-mx-3 flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
                >
                  <DayMark day={one.date} />
                  <span className="min-w-0 grow">
                    <span className="block truncate font-semibold">
                      {one.title}
                    </span>
                    <span className="block text-sm wrap-anywhere text-muted">
                      {one.inputs
                        .map(
                          ({ name, quantity, unit }) =>
                            `${name}, ${showQuantity(quantity, unit)}`,
                        )
                        .join(" · ")}
                    </span>
                  </span>
                  {one.cost !== null && (
                    <span className="shrink-0 text-sm text-muted tabular-nums">
                      {showMoney(one.cost)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          />
        </section>
      )}
    </article>
  );
}
