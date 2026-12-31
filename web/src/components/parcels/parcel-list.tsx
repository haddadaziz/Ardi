"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { buttonStyle } from "@/components/ui/button";
import type { Parcel } from "@/lib/api";
import { cornersOf } from "@/lib/geometry";
import { NextAlert } from "@/components/weather/next-alert";
import { OutlineIcon } from "./outline-icon";
import { useCropName } from "./use-crop-name";

const linkStyle =
  "inline-flex min-h-9 max-lg:min-h-11 items-center text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline";

/** The farm at a glance: pointing at a parcel lights it up on the map. */
export function ParcelList() {
  const t = useTranslations("Parcels");
  const format = useFormatter();
  const { farm, parcels, user } = useFarmMap();
  const isManager = user.role === "MANAGER";
  const active = parcels.filter(({ isArchived }) => !isArchived);
  const archivedCount = parcels.length - active.length;
  const total = active.reduce((sum, { areaHectares }) => sum + areaHectares, 0);
  const isEmpty = active.length === 0;
  // The first thing to do: the parcels are then drawn inside.
  const isUnbounded = isManager && isEmpty && !farm.outline;

  return (
    <div className="flex min-h-0 animate-rise flex-col gap-4">
      <div className="px-5">
        <PageHeading
          title={
            isUnbounded
              ? t("boundTitle")
              : isEmpty
                ? t("emptyTitle")
                : farm.name
          }
          subtitle={
            isUnbounded
              ? t("boundHint")
              : isEmpty
                ? t(isManager ? "emptyManager" : "emptyTechnician")
                : t(farm.areaHectares ? "summaryOfFarm" : "summary", {
                    count: active.length,
                    area: format.number(total, { maximumFractionDigits: 1 }),
                    farmArea: format.number(farm.areaHectares ?? 0, {
                      maximumFractionDigits: 1,
                    }),
                  })
          }
        />
      </div>
      {!isEmpty && <NextAlert />}
      {!isEmpty && (
        <ul className="parcel-list">
          {active.map((parcel) => (
            <li key={parcel.id}>
              <ParcelRow parcel={parcel} />
            </li>
          ))}
        </ul>
      )}
      {(isManager || archivedCount > 0) && (
        <div className="space-y-1 px-5">
          {isManager && (
            <Link
              href={isUnbounded ? "/domaine" : "/parcelles/nouvelle"}
              className={buttonStyle("primary")}
            >
              {t(isUnbounded ? "bound" : "draw")}
            </Link>
          )}
          <p className="flex flex-wrap justify-center gap-x-5">
            {isManager && !isUnbounded && (
              <Link href="/domaine" className={linkStyle}>
                {t(farm.outline ? "changeBounds" : "bound")}
              </Link>
            )}
            {archivedCount > 0 && (
              <Link href="/parcelles/archives" className={linkStyle}>
                {t("archivedLink", { count: archivedCount })}
              </Link>
            )}
          </p>
        </div>
      )}
    </div>
  );
}

function ParcelRow({ parcel }: { parcel: Parcel }) {
  const t = useTranslations("Parcels");
  const format = useFormatter();
  const tRotation = useTranslations("Rotation");
  const cropName = useCropName();
  const { pointedId, point } = useFarmMap();
  const { id, name, crop, areaHectares, polygon, rotationAlert } = parcel;

  return (
    <Link
      href={`/parcelles/${id}`}
      onPointerEnter={(event) => event.pointerType === "mouse" && point(id)}
      onPointerLeave={() => point(null)}
      data-pointed={id === pointedId}
      className="flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors duration-200 hover:bg-surface data-[pointed=true]:bg-surface max-lg:border max-lg:border-line max-lg:bg-surface"
    >
      <OutlineIcon corners={cornersOf(polygon)} className="size-10" />
      <span className="min-w-0 grow">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-sm text-muted">
          {crop ? cropName(crop.code) : t("bare")}
          {rotationAlert?.kind === "SAME_CROP" && (
            <span className="text-alert">
              {" · "}
              {tRotation("inARow", { seasons: rotationAlert.seasons })}
            </span>
          )}
        </span>
      </span>
      <span className="shrink-0 text-sm font-semibold tabular-nums">
        {t("area", {
          area: format.number(areaHectares, { maximumFractionDigits: 1 }),
        })}
      </span>
    </Link>
  );
}
