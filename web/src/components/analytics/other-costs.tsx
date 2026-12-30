"use client";

import { useTranslations } from "next-intl";
import type { Profitability } from "@/lib/api";
import { useDirhams } from "./use-dirhams";

const KINDS = ["livestock", "losses", "unassigned"] as const;

/** Spent by the farm, but for no crop: said, so that nobody believes it is counted. */
export function OtherCosts({ costs }: { costs: Profitability["otherCosts"] }) {
  const t = useTranslations("Profitability");
  const { showDirhams } = useDirhams();
  // A count that found more than expected gives a negative loss: it is shown too.
  const kinds = KINDS.filter((kind) => costs[kind] !== 0);
  if (kinds.length === 0) return null;
  return (
    <section>
      <h2 className="text-lg font-semibold">{t("others.title")}</h2>
      <p className="text-sm text-pretty text-muted">{t("others.hint")}</p>
      <dl className="divide-y divide-line">
        {kinds.map((kind) => (
          <div
            key={kind}
            className="flex items-baseline justify-between gap-4 py-2.5"
          >
            <dt className="text-pretty text-muted">{t(`others.${kind}`)}</dt>
            <dd className="font-semibold whitespace-nowrap">
              {showDirhams(costs[kind])}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
