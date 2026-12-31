"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";

const ACCOUNTS = "/administration/comptes";

export function AdminNav() {
  const t = useTranslations("Admin");
  const isAccounts = usePathname().startsWith(ACCOUNTS);
  const pages = [
    { key: "farms", href: "/administration", isOpen: !isAccounts },
    { key: "accounts", href: ACCOUNTS, isOpen: isAccounts },
  ] as const;

  return (
    // Under the logo on a phone.
    <nav aria-label={t("title")} className="max-sm:order-last max-sm:w-full">
      <ul className="flex gap-1 rounded-2xl border border-line p-1.5">
        {pages.map(({ key, href, isOpen }) => (
          <li key={key} className="max-sm:grow">
            <Link
              href={href}
              aria-current={isOpen ? "page" : undefined}
              className="flex h-11 items-center justify-center rounded-xl px-4 font-semibold transition-colors duration-200 hover:bg-surface aria-[current=page]:bg-lime aria-[current=page]:text-ground"
            >
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
