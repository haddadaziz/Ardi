"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFarmMap } from "@/components/map/map-context";
import type { Task } from "@/lib/api";
import { daysBetween } from "@/lib/days";
import { isLate } from "@/lib/tasks";
import { TaskRow } from "./parts";
import { TasksHeader } from "./tasks-header";

const groups = ["late", "today", "soon", "later"] as const;

function groupOf(task: Task, today: string): (typeof groups)[number] {
  if (isLate(task)) return "late";
  const days = daysBetween(today, task.scheduledDate);
  return days <= 0 ? "today" : days <= 7 ? "soon" : "later";
}

/** What remains to do, from the most urgent. */
export function TaskPanel({ today }: { today: string }) {
  const t = useTranslations("Tasks");
  const { tasks, user } = useFarmMap();
  const [isMineOnly, showMineOnly] = useState(false);
  const mine = tasks.filter(({ assignedTo }) => assignedTo.id === user.id);
  const shown = isMineOnly ? mine : tasks;

  return (
    <div className="animate-rise space-y-4">
      <TasksHeader view="list" />
      <div className="space-y-3 px-2">
        {/* Useful only when the work is shared. */}
        {mine.length < tasks.length && (
          <div
            role="group"
            aria-label={t("filter")}
            className="flex gap-4 px-3"
          >
            {[false, true].map((isMine) => (
              <button
                key={String(isMine)}
                type="button"
                aria-pressed={isMine === isMineOnly}
                onClick={() => showMineOnly(isMine)}
                className="min-h-9 max-lg:min-h-11 cursor-pointer text-sm font-semibold text-muted underline-offset-6 hover:text-ink aria-pressed:text-ink aria-pressed:underline"
              >
                {t(isMine ? "mine" : "everyone")}
              </button>
            ))}
          </div>
        )}
        {shown.length === 0 && (
          <p className="px-3 text-pretty text-muted">
            {t(tasks.length > 0 ? "noneMine" : "empty")}
          </p>
        )}
        {groups
          .map((group) => ({
            group,
            tasks: shown.filter((task) => groupOf(task, today) === group),
          }))
          .filter(({ tasks }) => tasks.length > 0)
          .map(({ group, tasks }) => (
            <section
              key={group}
              className={
                group === "late" ? "rounded-2xl bg-alert/10 py-2" : undefined
              }
            >
              <h2
                className={`px-3 pb-1 text-sm ${group === "late" ? "font-semibold text-alert" : "text-muted"}`}
              >
                {t(group)}
              </h2>
              {tasks.map((task) => (
                <TaskRow key={task.id} task={task} />
              ))}
            </section>
          ))}
      </div>
    </div>
  );
}
