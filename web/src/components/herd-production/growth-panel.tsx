"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { removeWeighing } from "@/app/herd-production-actions";
import { Missing, Remove, Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { DayMark } from "@/components/tasks/parts";
import { buttonStyle } from "@/components/ui/button";
import type { Animal, HerdGrowth } from "@/lib/api";
import { Figure, useWeight } from "./parts";

type GrowthPanelProps = {
  herdId: string;
  growth: HerdGrowth | null;
  /** Shows the weights of this animal only. */
  animal?: Pick<Animal, "id" | "tagNumber" | "status">;
};

/** The weights of a batch or of an animal, or the last one of each animal. */
export function GrowthPanel({ herdId, growth, animal }: GrowthPanelProps) {
  const t = useTranslations("Growth");
  const format = useFormatter();
  const showDay = useShowDay();
  const showWeight = useWeight();
  const { herds, user } = useFarmMap();
  const herd = herds.find(({ id }) => id === herdId);
  if (!herd || !growth) return <Missing what="herd" />;
  const { conversion } = growth;
  const isOverview = herd.tracking === "INDIVIDUAL" && !animal;
  const weighings = growth.weighings.filter(
    ({ animalId }, index, all) =>
      (!animal || animalId === animal.id) &&
      (!isOverview ||
        all.findIndex((one) => one.animalId === animalId) === index),
  );
  const last = isOverview ? undefined : weighings.at(0);
  const showGain = (grams: number) =>
    t("gain", {
      grams: format.number(grams, { signDisplay: "exceptZero" }),
    });
  const page = `/elevage/troupeaux/${herdId}`;
  const canAdd = herd.headcount > 0 && (!animal || animal.status === "ACTIVE");

  return (
    <article className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={[animal?.tagNumber, herd.name].filter(Boolean).join(" · ")}
        exit={animal ? `${page}/animaux/${animal.id}` : page}
        exitLabel={t("back")}
      />
      {weighings.length === 0 && (
        <p className="text-pretty text-muted">{t("empty")}</p>
      )}
      {last && (
        <div className="grid grid-cols-2 gap-3">
          <Figure
            label={t(animal ? "weight" : "averageWeight")}
            value={showWeight(last.weightKg)}
            hint={showDay(last.date)}
          />
          {last.dailyGain !== null && (
            <Figure
              label={t("dailyGain")}
              value={showGain(last.dailyGain)}
              hint={t("sinceLast")}
            />
          )}
        </div>
      )}
      {conversion && !animal && (
        <div className="rounded-2xl bg-surface px-4 py-3">
          <p className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-muted">{t("conversion")}</span>
            <span className="text-2xl font-bold tabular-nums">
              {format.number(conversion.ratio, { maximumFractionDigits: 2 })}
            </span>
          </p>
          <p className="text-sm text-pretty text-muted">
            {t("conversionHint", {
              ratio: conversion.ratio,
              feed: conversion.feedKg,
              from: showDay(conversion.from),
              to: showDay(conversion.to),
            })}
          </p>
        </div>
      )}
      {canAdd && (
        <Link
          href={`${page}/pesees/ajouter${animal ? `?animal=${animal.id}` : ""}`}
          className={buttonStyle("primary")}
        >
          {t("add")}
        </Link>
      )}
      {weighings.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">
            {t(isOverview ? "lastOfEach" : "all")}
          </h2>
          <Rows
            rows={weighings.map((one) => {
              const { id, date, weightKg, dailyGain, animalId } = one;
              const text = (
                <>
                  <DayMark day={date} />
                  <span className="min-w-0 grow">
                    {isOverview && (
                      <span className="block truncate font-semibold">
                        {one.animalTag}
                      </span>
                    )}
                    <span
                      className={
                        isOverview
                          ? "block text-sm text-muted"
                          : "block font-semibold tabular-nums"
                      }
                    >
                      {showWeight(weightKg)}
                    </span>
                    {!animalId && (
                      <span className="block text-sm text-muted">
                        {t("weighed", { count: one.animalCount })}
                      </span>
                    )}
                  </span>
                  {dailyGain !== null && (
                    <span
                      className={`shrink-0 text-sm tabular-nums ${dailyGain < 0 ? "text-alert" : "text-muted"}`}
                    >
                      {showGain(dailyGain)}
                    </span>
                  )}
                </>
              );
              return isOverview ? (
                <li key={id}>
                  <Link
                    href={`${page}/pesees?animal=${animalId}`}
                    className="-mx-3 flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
                  >
                    {text}
                  </Link>
                </li>
              ) : (
                <li
                  key={id}
                  className="flex min-h-11 flex-wrap items-center gap-3 py-2"
                >
                  {text}
                  {user.role === "MANAGER" && (
                    <Remove
                      isSmall
                      label={t("remove")}
                      question={t("removeQuestion")}
                      action={() => removeWeighing(herdId, id)}
                    />
                  )}
                </li>
              );
            })}
          />
        </section>
      )}
    </article>
  );
}
