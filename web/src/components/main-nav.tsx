"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { Logo } from "@/components/logo";
import { Icon } from "@/components/map/map-controls";
import { BARN } from "@/components/livestock/barn";

const pages = [
  {
    key: "map",
    href: "/",
    isOpen: (path: string) =>
      ["/", "/domaine"].includes(path) || path.startsWith("/parcelles"),
    icon: "M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20",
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
    key: "team",
    href: "/equipe",
    isOpen: (path: string) => path.startsWith("/equipe"),
    icon: "M15.5 20v-1.5a4 4 0 0 0-4-4h-4a4 4 0 0 0-4 4V20M9.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20.5 20v-1.5a4 4 0 0 0-3-3.85M15.5 4.15a3.5 3.5 0 0 1 0 6.7",
  },
] as const;

/**
 * A bar at the top on a desktop, and at the bottom under the thumb on a phone.
 * The number of items to buy again stays in sight from every page.
 */
export function MainNav({ lowStock }: { lowStock: number }) {
  const t = useTranslations("Nav");
  const path = usePathname();

  return (
    <nav
      aria-label={t("label")}
      className="main-nav z-3 border-line bg-ground max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:border-t lg:absolute lg:start-5 lg:top-5 lg:flex lg:items-center lg:gap-4 lg:rounded-2xl lg:border lg:p-1.5 lg:ps-4"
    >
      <div className="flex max-lg:hidden">
        <Logo className="h-8 [&>span]:text-[1.9rem]/8" />
      </div>
      <ul className="flex gap-1 max-lg:mx-auto max-lg:max-w-md max-lg:px-4 max-lg:py-2">
        {pages.map(({ key, href, isOpen, icon }) => (
          <li key={key} className="max-lg:flex-1">
            <Link
              href={href}
              aria-current={isOpen(path) ? "page" : undefined}
              className="flex items-center gap-2 rounded-xl px-3.5 font-semibold transition-colors duration-200 hover:bg-surface aria-[current=page]:bg-lime aria-[current=page]:text-ground max-lg:h-13 max-lg:flex-col max-lg:justify-center max-lg:gap-0.5 max-lg:text-xs lg:h-11"
            >
              <span className="relative">
                <Icon path={icon} />
                {key === "stock" && lowStock > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -end-1.5 -top-2 grid h-4 min-w-4 place-items-center rounded-full bg-alert px-1 text-[0.6875rem] leading-none font-bold text-ground tabular-nums ring-2 ring-ground"
                  >
                    {lowStock}
                  </span>
                )}
              </span>
              {t(key)}
              {key === "stock" && lowStock > 0 && (
                <span className="sr-only">
                  {t("lowStock", { count: lowStock })}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
