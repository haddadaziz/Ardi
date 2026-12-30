import { useTranslations } from "next-intl";
import type { Parcel } from "@/lib/api";

/** What attacks a parcel, or that nothing does, with its colour on the map. */
export function HealthBadge({ health }: Pick<Parcel, "health">) {
  const t = useTranslations("Health");
  const { level, issues } = health;
  return (
    <span
      data-soil={level}
      className="inline-flex items-center gap-2 font-semibold text-(--soil)"
    >
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-full bg-(--soil)"
      />
      {issues.join(", ") || t(`levels.${level}`)}
    </span>
  );
}
