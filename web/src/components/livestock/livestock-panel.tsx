"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  ExpectedDay,
  useMotherName,
} from "@/components/herd-production/breeding-panel";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { buttonStyle } from "@/components/ui/button";
import type { Breeding, Building } from "@/lib/api";
import { daysBetween } from "@/lib/days";
import { HerdRow, OccupancyBar } from "./parts";

/** Early enough to prepare the place and the person. */
const BIRTH_NOTICE_DAYS = 30;

type LivestockPanelProps = {
  /** The closest first. */
  births: Breeding[];
  today: string;
};

/** Every building with its herds, then the herds that live outside. */
export function LivestockPanel({ births, today }: LivestockPanelProps) {
  const t = useTranslations("Livestock");
  const { buildings, herds, user } = useFarmMap();
  const isManager = user.role === "MANAGER";
  const isEmpty = buildings.length === 0 && herds.length === 0;
  const total = herds.reduce((sum, { headcount }) => sum + headcount, 0);
  // Its animals came, and all of them left: a band of chickens, for example.
  const past = herds.filter(
    ({ headcount, arrivalDate }) => headcount === 0 && arrivalDate !== null,
  );
  const current = herds.filter((herd) => !past.includes(herd));
  const outside = current.filter(({ buildingId }) => !buildingId);

  return (
    <div className="animate-rise space-y-4">
      <div className="px-5">
        <PageHeading
          title={t("title")}
          subtitle={
            isEmpty
              ? t(isManager ? "empty" : "emptyTechnician")
              : t("summary", {
                  animals: total,
                  buildings: buildings.length,
                })
          }
        />
      </div>
      <Births
        today={today}
        births={births.filter(
          ({ expectedOn }) =>
            daysBetween(today, expectedOn) <= BIRTH_NOTICE_DAYS,
        )}
      />
      {!isEmpty && (
        <div className="space-y-3 px-2">
          {buildings.map((building) => (
            <section key={building.id}>
              <BuildingRow building={building} />
              {current
                .filter(({ buildingId }) => buildingId === building.id)
                .map((herd) => (
                  <div key={herd.id} className="ps-4">
                    <HerdRow herd={herd} />
                  </div>
                ))}
            </section>
          ))}
          {outside.length > 0 && (
            <section>
              <h2 className="px-3 pb-1 text-sm text-muted">{t("outside")}</h2>
              {outside.map((herd) => (
                <HerdRow key={herd.id} herd={herd} />
              ))}
            </section>
          )}
          {past.length > 0 && (
            <details>
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-muted hover:text-ink">
                {t("past", { count: past.length })}
              </summary>
              {past.map((herd) => (
                <HerdRow key={herd.id} herd={herd} />
              ))}
            </details>
          )}
        </div>
      )}
      {isManager && (
        <div
          className={`px-5 ${isEmpty ? "" : "grid grid-cols-[2fr_3fr] gap-3"}`}
        >
          <Link
            href="/elevage/batiments/nouveau"
            className={buttonStyle(isEmpty ? "primary" : "outline")}
          >
            {t(isEmpty ? "placeFirst" : "addBuilding")}
          </Link>
          {!isEmpty && (
            <Link
              href="/elevage/troupeaux/nouveau"
              className={buttonStyle("primary")}
            >
              {t("addHerd")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}

function Births({ births, today }: LivestockPanelProps) {
  const t = useTranslations("Livestock");
  const { herds } = useFarmMap();
  const nameOf = useMotherName();
  if (births.length === 0) return null;
  return (
    <section className="px-2">
      <h2 className="px-3 pb-1 text-sm text-muted">{t("births")}</h2>
      {births.map((birth) => (
        <Link
          key={birth.id}
          href={`/elevage/troupeaux/${birth.herdId}/reproduction`}
          className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
        >
          <span className="min-w-0">
            <span className="block truncate font-semibold">
              {nameOf(birth)}
            </span>
            <span className="block truncate text-sm text-muted">
              {herds.find(({ id }) => id === birth.herdId)?.name}
            </span>
          </span>
          <ExpectedDay breeding={birth} today={today} />
        </Link>
      ))}
    </section>
  );
}

function BuildingRow({ building }: { building: Building }) {
  const t = useTranslations("Livestock");
  const { id, name, headcount, capacity } = building;
  return (
    <Link
      href={`/elevage/batiments/${id}`}
      className="block rounded-2xl bg-surface px-3 py-2.5 transition-colors duration-200 hover:bg-line/60"
    >
      <span className="mb-2 flex items-baseline justify-between gap-3 font-semibold">
        <span className="truncate">{name}</span>
        <span
          className={`shrink-0 text-sm tabular-nums ${headcount > capacity ? "text-alert" : ""}`}
        >
          {t("ratio", { headcount, capacity })}
        </span>
      </span>
      <OccupancyBar {...building} />
    </Link>
  );
}
