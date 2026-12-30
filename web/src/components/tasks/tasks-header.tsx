"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { buttonStyle } from "@/components/ui/button";

/** The same top for the list and for the calendar. */
export function TasksHeader({ view }: { view: "list" | "calendar" }) {
  const t = useTranslations("Tasks");
  const { tasks } = useFarmMap();
  const views = [
    ["list", "/interventions"],
    ["calendar", "/interventions/calendrier"],
  ] as const;
  return (
    <div className="space-y-4 px-5">
      <PageHeading
        title={t("title")}
        subtitle={t("summary", { count: tasks.length })}
      />
      <Link href="/interventions/nouvelle" className={buttonStyle("primary")}>
        {t("plan")}
      </Link>
      <nav
        aria-label={t("views")}
        className="grid grid-cols-2 gap-1 rounded-2xl bg-surface p-1"
      >
        {views.map(([key, href]) => (
          <Link
            key={key}
            href={href}
            aria-current={key === view ? "page" : undefined}
            className="grid min-h-10 place-items-center rounded-xl font-semibold text-muted transition-colors duration-200 hover:text-ink aria-[current=page]:bg-ground aria-[current=page]:text-ink"
          >
            {t(key)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
