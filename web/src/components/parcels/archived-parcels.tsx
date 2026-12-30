"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { buttonStyle } from "@/components/ui/button";
import { cornersOf } from "@/lib/geometry";
import { OutlineIcon } from "./outline-icon";
import { useCropName } from "./use-crop-name";

/** Opening one shows it on the map, where the manager can bring it back. */
export function ArchivedParcels() {
  const t = useTranslations("Parcels");
  const cropName = useCropName();
  const { parcels } = useFarmMap();
  const archived = parcels.filter(({ isArchived }) => isArchived);

  return (
    <div className="flex min-h-0 animate-rise flex-col gap-4">
      <div className="px-5">
        <PageHeading
          title={t("archives.title")}
          subtitle={t(
            archived.length > 0 ? "archives.subtitle" : "archives.empty",
          )}
        />
      </div>
      {archived.length > 0 && (
        <ul className="parcel-list">
          {archived.map(({ id, name, crop, polygon }) => (
            <li key={id}>
              <Link
                href={`/parcelles/${id}`}
                className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-200 hover:bg-surface max-lg:border max-lg:border-line max-lg:bg-surface"
              >
                <OutlineIcon
                  corners={cornersOf(polygon)}
                  className="size-10 opacity-60 grayscale"
                />
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{name}</span>
                  <span className="block truncate text-sm text-muted">
                    {crop ? cropName(crop.code) : t("bare")}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="px-5">
        <Link href="/" className={buttonStyle("outline")}>
          {t("back")}
        </Link>
      </div>
    </div>
  );
}
