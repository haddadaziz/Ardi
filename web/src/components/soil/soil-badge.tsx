import { useTranslations } from "next-intl";
import type { SoilLevel } from "@/lib/api";

/** The state of a soil in two words, with its colour on the map. */
export function SoilBadge({ level }: { level: SoilLevel }) {
  const t = useTranslations("Soil");
  return (
    <span
      data-soil={level}
      className="inline-flex items-center gap-2 font-semibold text-(--soil)"
    >
      <span aria-hidden="true" className="size-2.5 rounded-full bg-(--soil)" />
      {t(`levels.${level}`)}
    </span>
  );
}
