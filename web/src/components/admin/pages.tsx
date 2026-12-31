import { useTranslations } from "next-intl";
import Link from "next/link";
import { type Filters, linkTo, type Page } from "@/lib/admin";

type PagesProps = {
  path: string;
  filters: Filters;
  page: Omit<Page<unknown>, "items">;
};

const linkStyle =
  "inline-flex h-11 items-center rounded-2xl border border-line px-4 font-semibold transition-colors duration-200 hover:border-muted hover:bg-surface";

/** How many results there are, and the way to the others. */
export function Pages({ path, filters, page }: PagesProps) {
  const t = useTranslations("Admin");
  const { page: current, pageCount, total } = page;
  return (
    <div className="flex flex-wrap items-center gap-3 text-muted">
      <p className="me-auto">
        {t("results", { count: total })}
        {pageCount > 1 && ` · ${t("position", { page: current, pageCount })}`}
      </p>
      {current > 1 && (
        <Link
          href={linkTo(path, filters, Math.min(current - 1, pageCount))}
          className={linkStyle}
        >
          {t("previous")}
        </Link>
      )}
      {current < pageCount && (
        <Link href={linkTo(path, filters, current + 1)} className={linkStyle}>
          {t("next")}
        </Link>
      )}
    </div>
  );
}
