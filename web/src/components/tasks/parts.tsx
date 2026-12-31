"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { useAmounts } from "@/components/stock/use-amounts";
import { buttonStyle } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import type { Task } from "@/lib/api";
import { dayOf, isLate } from "@/lib/tasks";

export function MissingTask() {
  const t = useTranslations("Tasks");
  return (
    <div className="animate-rise space-y-4 px-5">
      <PageHeading title={t("missing")} subtitle={t("missingHint")} />
      <Link href="/interventions" className={buttonStyle("outline")}>
        {t("back")}
      </Link>
    </div>
  );
}

/** The parcel or the herd of a task, by its name. */
export function usePlaceName() {
  const { parcels, herds } = useFarmMap();
  return ({ parcelId, herdId }: Pick<Task, "parcelId" | "herdId">) =>
    [...parcels, ...herds].find(({ id }) => id === (parcelId ?? herdId))?.name;
}

/** The day at the start of a row. */
export function DayMark({ day, isAlert }: { day: string; isAlert?: boolean }) {
  const format = useFormatter();
  const date = new Date(`${day}T00:00:00Z`);
  return (
    <span
      className={`w-10 shrink-0 text-center leading-tight ${isAlert ? "text-alert" : ""}`}
    >
      <span className="block text-lg font-bold tabular-nums">
        {format.dateTime(date, { day: "numeric", timeZone: "UTC" })}
      </span>
      <span className="block text-xs text-muted">
        {format.dateTime(date, { month: "short", timeZone: "UTC" })}
      </span>
    </span>
  );
}

/** A task in a list, its day first. Pointing at it lights up its parcel. */
export function TaskRow({ task }: { task: Task }) {
  const placeName = usePlaceName();
  const { showMoney } = useAmounts();
  const { point } = useFarmMap();
  const { id, title, status, assignedTo, parcelId, totalCost } = task;
  return (
    <Link
      href={`/interventions/${id}`}
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && point(parcelId)
      }
      onPointerLeave={() => point(null)}
      className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <DayMark day={dayOf(task)} isAlert={isLate(task)} />
      <span className="min-w-0 grow">
        <span
          className={`block font-semibold wrap-anywhere ${status === "CANCELLED" ? "text-muted line-through" : ""}`}
        >
          {title}
        </span>
        <span className="block text-sm text-muted">
          <Details parts={[placeName(task), assignedTo.fullName]} />
        </span>
      </span>
      {status !== "TODO" && (
        <span className="shrink-0 text-end text-sm">
          <StatusName status={status} />
          {totalCost !== null && (
            <span className="block text-muted tabular-nums">
              {showMoney(totalCost)}
            </span>
          )}
        </span>
      )}
    </Link>
  );
}

export function StatusName({ status }: Pick<Task, "status">) {
  const t = useTranslations("Tasks");
  const style = {
    TODO: "",
    IN_PROGRESS: "text-[#f0c04f]",
    COMPLETED: "text-lime",
    CANCELLED: "text-muted",
  }[status];
  return (
    <span className={`block font-semibold ${style}`}>
      {t(`statuses.${status}`)}
    </span>
  );
}
