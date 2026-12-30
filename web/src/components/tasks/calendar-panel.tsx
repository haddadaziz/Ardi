"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import { Icon } from "@/components/map/map-controls";
import type { Task } from "@/lib/api";
import { dayOf, isLate, isOpen } from "@/lib/tasks";
import { TaskRow } from "./parts";
import { TasksHeader } from "./tasks-header";

/** More would not fit in a day. The number is read aloud, and the list shows them. */
const MAX_DOTS = 3;

type ShownParts = Pick<
  Intl.DateTimeFormatOptions,
  "weekday" | "day" | "month" | "year"
>;

type CalendarPanelProps = {
  /** Such as "2026-12". */
  month: string;
  tasks: Task[];
  today: string;
};

/** Every task of a month, finished ones included, on its day. */
export function CalendarPanel({ month, tasks, today }: CalendarPanelProps) {
  const t = useTranslations("Tasks");
  const format = useFormatter();
  const [chosen, choose] = useState<string | null>(null);
  const first = new Date(`${month}-01T00:00:00Z`);
  const length = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  // Weeks start on Monday.
  const blanks = (first.getUTCDay() + 6) % 7;
  const days = Array.from(
    { length },
    (_, index) => `${month}-${String(index + 1).padStart(2, "0")}`,
  );
  const tasksOf = (day: string) => tasks.filter((task) => dayOf(task) === day);
  const monthAt = (step: number) =>
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + step, 1))
      .toISOString()
      .slice(0, 7);
  const show = (day: string, options: ShownParts) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), {
      ...options,
      timeZone: "UTC",
    });
  const listed = (chosen ? tasksOf(chosen) : tasks).toSorted((a, b) =>
    dayOf(a).localeCompare(dayOf(b)),
  );

  return (
    <div className="animate-rise space-y-4">
      <TasksHeader view="calendar" />
      <div className="px-5">
        <div className="flex items-center justify-between">
          <MonthLink month={monthAt(-1)} label={t("previousMonth")} />
          <h2
            aria-live="polite"
            className="font-semibold first-letter:uppercase"
          >
            {show(`${month}-01`, { month: "long", year: "numeric" })}
          </h2>
          <MonthLink month={monthAt(1)} label={t("nextMonth")} isNext />
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1 text-center">
          {/* The first of January 2024 was a Monday. */}
          {Array.from({ length: 7 }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              className="text-xs text-muted capitalize"
            >
              {show(`2024-01-0${index + 1}`, { weekday: "short" })}
            </span>
          ))}
          {days.map((day, index) => {
            const own = tasksOf(day);
            return (
              <button
                key={day}
                type="button"
                aria-pressed={day === chosen}
                aria-current={day === today ? "date" : undefined}
                aria-label={t("dayCount", {
                  day: show(day, { day: "numeric", month: "long" }),
                  count: own.length,
                })}
                onClick={() => choose(day === chosen ? null : day)}
                style={
                  index === 0 ? { gridColumnStart: blanks + 1 } : undefined
                }
                className="flex h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-sm tabular-nums transition-colors duration-200 hover:bg-surface aria-pressed:bg-surface aria-pressed:ring-2 aria-pressed:ring-lime aria-[current=date]:font-bold aria-[current=date]:text-lime"
              >
                {index + 1}
                <span className="flex h-1.5 gap-0.5">
                  {own.slice(0, MAX_DOTS).map((task) => (
                    <span
                      key={task.id}
                      className={`size-1.5 rounded-full ${isLate(task) ? "bg-alert" : isOpen(task) ? "bg-lime" : "bg-field"}`}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="px-2">
        {listed.length === 0 && (
          <p className="px-3 text-muted">
            {t(chosen ? "noneOnDay" : "noneInMonth")}
          </p>
        )}
        {listed.map((task) => (
          <TaskRow key={task.id} task={task} />
        ))}
        {chosen && tasks.length > listed.length && (
          <button
            type="button"
            onClick={() => choose(null)}
            className="min-h-11 cursor-pointer px-3 text-sm font-semibold text-lime underline-offset-4 hover:underline"
          >
            {t("wholeMonth")}
          </button>
        )}
      </div>
    </div>
  );
}

function MonthLink(props: { month: string; label: string; isNext?: boolean }) {
  return (
    <Link
      href={`/interventions/calendrier?mois=${props.month}`}
      aria-label={props.label}
      title={props.label}
      className="grid size-11 place-items-center rounded-2xl text-muted transition-colors duration-200 hover:bg-surface hover:text-ink rtl:-scale-x-100"
    >
      <Icon path={props.isNext ? "M9 6l6 6-6 6" : "M15 6l-6 6 6 6"} />
    </Link>
  );
}
