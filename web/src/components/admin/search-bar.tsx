"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { type FormEvent, useTransition } from "react";
import { type Filters, linkTo } from "@/lib/admin";

type SearchBarProps = {
  path: string;
  filters: Filters;
  placeholder: string;
  /** The choice that filters nothing. */
  filterLabel: string;
  options: [value: string, label: string][];
};

const controlStyle =
  "h-12 min-w-0 rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 hover:border-muted";

/** The filters are in the address: a result can be shared, or found again with "back". */
export function SearchBar(props: SearchBarProps) {
  const { path, filters, placeholder, filterLabel, options } = props;
  const t = useTranslations("Admin");
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function search(form: HTMLFormElement) {
    const data = new FormData(form);
    const next = {
      search: String(data.get("recherche")).trim(),
      choice: String(data.get("filtre")),
      page: 1,
    };
    startTransition(() => router.push(linkTo(path, next, 1)));
  }

  return (
    <form
      // Written again when "back" or a link changes the address.
      key={`${filters.search}|${filters.choice}`}
      role="search"
      action={path}
      aria-busy={isPending}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        search(event.currentTarget);
      }}
      className="flex flex-wrap gap-3 transition-opacity duration-200 aria-busy:opacity-50"
    >
      <input
        type="search"
        name="recherche"
        aria-label={placeholder}
        placeholder={placeholder}
        defaultValue={filters.search}
        maxLength={100}
        className={`${controlStyle} grow basis-64 placeholder:text-muted`}
      />
      <select
        name="filtre"
        aria-label={filterLabel}
        defaultValue={filters.choice}
        onChange={({ target }) => target.form && search(target.form)}
        className={`${controlStyle} cursor-pointer max-sm:grow`}
      >
        <option value="">{filterLabel}</option>
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <button
        type="submit"
        className="h-12 cursor-pointer rounded-2xl bg-lime px-5 font-bold text-ground transition duration-200 hover:bg-lime-bright active:scale-[0.98]"
      >
        {t("search")}
      </button>
    </form>
  );
}
