"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import type { StockJournal } from "@/lib/api";
import { MovementRow } from "./parts";

type JournalPanelProps = { journal: StockJournal; isLatest: boolean };

/** The movements of every item, the latest day first. */
export function JournalPanel({ journal, isLatest }: JournalPanelProps) {
  const t = useTranslations("Stock");
  const { movements, next } = journal;
  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("journal")}
        subtitle={t("journalHint")}
        exit="/stocks"
        exitLabel={t("back")}
      />
      {movements.length === 0 && <p>{t("noJournal")}</p>}
      <ul className="divide-y divide-line">
        {movements.map(({ itemId, itemName, ...movement }) => (
          <MovementRow
            key={movement.id}
            movement={movement}
            unit={movement.unit}
            title={
              <Link
                href={`/stocks/${itemId}`}
                className="py-2.5 underline-offset-4 hover:underline"
              >
                {itemName}
              </Link>
            }
          />
        ))}
      </ul>
      {next !== null && (
        <Link
          href={`/stocks/journal?avant=${next}`}
          className={buttonStyle("outline")}
        >
          {t("older")}
        </Link>
      )}
      {!isLatest && (
        <Link href="/stocks/journal" className={buttonStyle("outline")}>
          {t("latest")}
        </Link>
      )}
    </article>
  );
}
