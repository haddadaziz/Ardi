"use client";

import { useTranslations } from "next-intl";
import { RotationHeader } from "@/components/rotation/rotation-header";
import type { AnimalLot } from "@/lib/api";
import { AnimalLots } from "./parts";

/** Every lot of eggs and milk of the farm. */
export function AnimalLotsPanel({ lots }: { lots: AnimalLot[] }) {
  const t = useTranslations("AnimalLots");
  return (
    <article className="animate-rise space-y-3">
      <div className="px-5">
        <RotationHeader
          title={t("title")}
          subtitle={t("summary", { count: lots.length })}
          exit="/recoltes"
          exitLabel={t("backToHarvests")}
        />
      </div>
      <div className="space-y-3 px-2">
        {lots.length === 0 && (
          <p className="px-3 text-pretty text-muted">{t("empty")}</p>
        )}
        <AnimalLots lots={lots} />
      </div>
    </article>
  );
}
