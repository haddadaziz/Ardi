import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";

type Tile = { label: string; value: string; note?: string };

export function Tiles({ tiles }: { tiles: Tile[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {tiles.map(({ label, value, note }) => (
        <div key={label} className="rounded-2xl bg-surface p-4">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="text-3xl font-bold tracking-tight whitespace-nowrap tabular-nums rtl:tracking-normal">
            {value}
          </dd>
          {note && <dd className="text-sm text-pretty text-muted">{note}</dd>}
        </div>
      ))}
    </dl>
  );
}

export function useDates() {
  const t = useTranslations("Admin");
  const format = useFormatter();
  const showDay = (date: string) =>
    format.dateTime(new Date(date), { dateStyle: "medium" });
  return {
    showDay,
    showVisit: (date: string | null) => (date ? showDay(date) : t("never")),
  };
}

type TableProps = {
  caption: string;
  /** The first one names the row. A phone only shows those that are not wide. */
  columns: { label: string; isWide?: boolean }[];
  empty: string;
  rows: { key: string; cells: ReactNode[] }[];
};

export function Table({ caption, columns, empty, rows }: TableProps) {
  if (rows.length === 0) return <p className="text-muted">{empty}</p>;
  const styleOf = (index: number) =>
    `${index > 0 ? "ps-4" : ""} ${columns[index].isWide ? "max-md:hidden" : ""}`;
  return (
    <table className="w-full">
      <caption className="sr-only">{caption}</caption>
      <thead className="border-b border-line text-sm text-muted">
        <tr>
          {columns.map(({ label }, index) => (
            <th
              key={label}
              scope="col"
              className={`py-2 text-start font-normal ${styleOf(index)}`}
            >
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map(({ key, cells: [name, ...others] }) => (
          <tr key={key}>
            <th scope="row" className="py-2.5 text-start font-normal">
              {name}
            </th>
            {others.map((cell, index) => (
              <td
                key={columns[index + 1].label}
                className={`py-2.5 ${styleOf(index + 1)}`}
              >
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
