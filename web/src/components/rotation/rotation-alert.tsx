"use client";

import Link from "next/link";
import { useMessages, useTranslations } from "next-intl";
import { Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import type { Parcel, RotationAlert } from "@/lib/api";

const cardStyle =
  "flex items-start gap-3 rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-alert";

/** Two arrows that turn: the same thing comes back. */
const AlertIcon = () => (
  <Icon
    path="M4 11a8 8 0 0 1 14-4.5L20 9M20 4v5h-5M20 13a8 8 0 0 1-14 4.5L4 15M4 20v-5h5"
    className="mt-0.5 size-5"
  />
);

/** Why the crop is a poor choice here. It never forbids it. */
export function AlertCard({
  alert,
  code,
}: {
  alert: RotationAlert;
  code: string;
}) {
  const t = useTranslations("Rotation");
  const families = useMessages().CropFamilies as Record<string, string>;
  const { crops } = useFarmMap();
  const family = crops.find((crop) => crop.code === code)?.family ?? "";

  return (
    <div className={`animate-reveal ${cardStyle}`}>
      <AlertIcon />
      <div>
        <p className="font-semibold">
          {t(`alert.${alert.kind}`, { seasons: alert.seasons })}
        </p>
        <p className="text-sm text-pretty">
          {t(`why.${alert.kind}`, { family: families[family] ?? family })}
        </p>
      </div>
    </div>
  );
}

/** On the page of the parcel: opens the advice. */
export function AlertBanner({ parcel }: { parcel: Parcel }) {
  const t = useTranslations("Rotation");
  const { kind, seasons } = parcel.rotationAlert!;
  return (
    <Link
      href={`/parcelles/${parcel.id}/rotation`}
      className={`mt-3 transition-colors duration-200 hover:bg-alert/15 ${cardStyle}`}
    >
      <AlertIcon />
      <span>
        <span className="block font-semibold">
          {t(`alert.${kind}`, { seasons })}
        </span>
        <span className="block text-sm underline underline-offset-4">
          {t("see")}
        </span>
      </span>
    </Link>
  );
}
