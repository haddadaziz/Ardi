"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import { BuildingAlerts } from "@/components/weather/building-alerts";
import { HerdRow, Missing, OccupancyBar } from "./parts";

export function BuildingSheet({ id }: { id: string }) {
  const t = useTranslations("Livestock");
  const { buildings, herds, user } = useFarmMap();
  const building = buildings.find((building) => building.id === id);
  if (!building) return <Missing what="building" />;
  const { name, type, headcount, capacity } = building;
  const housed = herds.filter(({ buildingId }) => buildingId === id);

  return (
    <article key={id} className="animate-rise space-y-4">
      <div className="space-y-4 px-5">
        <RotationHeader
          title={name}
          subtitle={t(`buildings.${type}`)}
          exit="/elevage"
          exitLabel={t("back")}
        />
        <div className="space-y-2">
          <p className="text-2xl font-bold tracking-tight tabular-nums rtl:tracking-normal">
            {t("occupancy", { headcount, capacity })}
          </p>
          <OccupancyBar {...building} />
          {headcount > capacity && (
            <p role="alert" className="text-pretty text-alert">
              {t("full", { count: headcount - capacity })}
            </p>
          )}
        </div>
        <BuildingAlerts id={id} />
      </div>
      <div className="px-2">
        {housed.length > 0 ? (
          housed.map((herd) => <HerdRow key={herd.id} herd={herd} />)
        ) : (
          <p className="px-3 text-pretty text-muted">{t("noHerd")}</p>
        )}
      </div>
      {user.role === "MANAGER" && (
        <div className="grid grid-cols-[2fr_3fr] gap-3 px-5">
          <Link
            href={`/elevage/batiments/${id}/modifier`}
            className={buttonStyle("outline")}
          >
            {t("edit")}
          </Link>
          <Link
            href={`/elevage/troupeaux/nouveau?batiment=${id}`}
            className={buttonStyle("primary")}
          >
            {t("addHerd")}
          </Link>
        </div>
      )}
    </article>
  );
}
