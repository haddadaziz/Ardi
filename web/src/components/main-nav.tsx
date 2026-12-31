"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Logo, LogoMark } from "@/components/logo";
import { Icon } from "@/components/map/map-controls";
import { BARN } from "@/components/livestock/barn";
import type { StockItem, Task, User } from "@/lib/api";
import { isLowStock } from "@/lib/low-stock";
import { isLate } from "@/lib/tasks";

const pages = [
  {
    key: "map",
    href: "/",
    isOpen: (path: string) =>
      ["/", "/domaine"].includes(path) || path.startsWith("/parcelles"),
    icon: "M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20",
  },
  {
    key: "tasks",
    href: "/interventions",
    isOpen: (path: string) => path.startsWith("/interventions"),
    icon: "M8 3v4M16 3v4M4 10h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 15l2 2 4-4",
  },
  {
    key: "harvests",
    href: "/recoltes",
    isOpen: (path: string) => path.startsWith("/recoltes"),
    icon: "M4 10h16l-1.6 9.2a1 1 0 0 1-1 .8H6.6a1 1 0 0 1-1-.8L4 10zM7.5 10L12 4l4.5 6M9.5 13.5v3M14.5 13.5v3",
  },
  {
    key: "livestock",
    href: "/elevage",
    isOpen: (path: string) => path.startsWith("/elevage"),
    icon: BARN,
  },
  {
    key: "stock",
    href: "/stocks",
    isOpen: (path: string) => path.startsWith("/stocks"),
    icon: "M21 8l-9-5-9 5v8l9 5 9-5V8zM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5",
  },
  {
    key: "profitability",
    href: "/rentabilite",
    isOpen: (path: string) => path.startsWith("/rentabilite"),
    icon: "M4 20h16M7 16v-4M12 16V5M17 16V9",
  },
  {
    key: "team",
    href: "/equipe",
    isOpen: (path: string) => path.startsWith("/equipe"),
    icon: "M15.5 20v-1.5a4 4 0 0 0-4-4h-4a4 4 0 0 0-4 4V20M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20.5 20v-1.5a4 4 0 0 0-3-3.85M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
  },
] as const;

/**
 * A bar at the top on a desktop, and at the bottom under the thumb on a phone.
 * The late tasks and the items to buy again stay in sight from every page.
 */
export function MainNav({
  user,
  tasks,
  stock,
}: {
  user: User;
  tasks: Task[];
  stock: StockItem[];
}) {
  const t = useTranslations("Nav");
  const path = usePathname();
  const isManager = user.role === "MANAGER";
  const lateTasks = tasks.filter(isLate).length;
  const lowStock = stock.filter(isLowStock).length;
  const alerts: Partial<Record<string, { count: number; label: string }>> = {
    tasks: { count: lateTasks, label: t("lateTasks", { count: lateTasks }) },
    stock: { count: lowStock, label: t("lowStock", { count: lowStock }) },
  };

  return (
    <nav
      aria-label={t("label")}
      className="main-nav z-3 border-line bg-ground max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:border-t lg:absolute lg:start-5 lg:top-5 lg:flex lg:items-center lg:gap-1.5 lg:rounded-2xl lg:border lg:p-1.5 xl:gap-3 xl:ps-4"
    >
      {/* The whole name does not fit beside seven pages on a small desktop. */}
      <LogoMark className="ms-2 h-7 shrink-0 max-lg:hidden xl:hidden" />
      <div className="flex max-xl:hidden">
        <Logo className="h-8 [&>span]:text-[1.9rem]/8" />
      </div>
      <ul className="flex gap-0.5 xl:gap-1 max-lg:mx-auto max-lg:max-w-md max-lg:gap-0 max-lg:px-2 max-lg:py-2">
        {pages.map(({ key, href, isOpen, icon }) => {
          if (key === "profitability" && !isManager) return null;
          // Seven pages are too many for a phone: the menu of the account has this one.
          const isHiddenOnPhone = key === "team" && isManager;
          const alert = alerts[key]?.count ? alerts[key] : null;
          return (
            <li
              key={key}
              className={`max-lg:flex-1 ${isHiddenOnPhone ? "max-lg:hidden" : ""}`}
            >
              <Link
                href={href}
                aria-current={isOpen(path) ? "page" : undefined}
                className="flex items-center gap-2 rounded-xl px-2.5 font-semibold transition-colors duration-200 hover:bg-surface aria-[current=page]:bg-lime aria-[current=page]:text-ground max-lg:h-13 max-lg:flex-col max-lg:justify-center max-lg:gap-0.5 max-lg:px-0 max-lg:text-[0.6875rem] max-lg:tracking-tight lg:h-11 xl:px-3"
              >
                <span className="relative">
                  <Icon path={icon} />
                  {alert && (
                    <span
                      aria-hidden="true"
                      className="absolute -end-1.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-alert px-1 text-[0.6875rem] leading-none font-bold text-ground tabular-nums ring-2 ring-ground"
                    >
                      {alert.count}
                    </span>
                  )}
                </span>
                {t(key)}
                {alert && <span className="sr-only">{alert.label}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
