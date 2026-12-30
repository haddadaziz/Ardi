"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useState, useTransition } from "react";
import { archiveParcel, restoreParcel } from "@/app/parcel-actions";
import { closeStyle, Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import { useViewMode } from "@/components/map/use-view-mode";
import { PageHeading } from "@/components/page-heading";
import { Button, buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { Parcel } from "@/lib/api";
import { useShowDay } from "@/components/livestock/use-show-day";
import { HealthBadge } from "@/components/health/health-badge";
import { AlertBanner } from "@/components/rotation/rotation-alert";
import { MiniStrip } from "@/components/rotation/season-strip";
import { SoilBadge } from "@/components/soil/soil-badge";
import { ParcelWeatherLink } from "@/components/weather/parcel-weather";
import { useCropName } from "./use-crop-name";

/** The page of a parcel, next to its 3D view. */
export function ParcelSheet({ id }: { id: string }) {
  const { parcels } = useFarmMap();
  const parcel = parcels.find((parcel) => parcel.id === id);
  // A new parcel starts without the question or the error of the previous one.
  return parcel ? <Sheet key={id} parcel={parcel} /> : <MissingParcel />;
}

export function MissingParcel() {
  const t = useTranslations("Parcels");
  return (
    <div className="animate-rise space-y-4 px-5">
      <PageHeading title={t("missing")} subtitle={t("missingHint")} />
      <Link href="/" className={buttonStyle("outline")}>
        {t("back")}
      </Link>
    </div>
  );
}

function Sheet({ parcel }: { parcel: Parcel }) {
  const t = useTranslations("Parcels");
  const tSoils = useTranslations("SoilTypes");
  const tIrrigation = useTranslations("Irrigation");
  const format = useFormatter();
  const cropName = useCropName();
  const tTasks = useTranslations("Tasks");
  const showDay = useShowDay();
  const { user, tasks } = useFarmMap();
  const { is3D } = useViewMode();
  const {
    id,
    name,
    crop,
    areaHectares,
    soilType,
    irrigationSystem,
    isArchived,
  } = parcel;
  const isManager = user.role === "MANAGER";
  const taskCount = tasks.filter(({ parcelId }) => parcelId === id).length;
  const area = format.number(areaHectares, { maximumFractionDigits: 2 });

  return (
    <article className="animate-rise px-5">
      <header className="flex items-start justify-between gap-3">
        <PageHeading
          title={name}
          subtitle={crop ? cropName(crop.code) : t("bare")}
        />
        <Link
          href="/"
          aria-label={t("close")}
          title={t("close")}
          className={closeStyle}
        >
          <Icon path="M6 6l12 12M18 6L6 18" />
        </Link>
      </header>
      {isArchived && (
        <p className="mt-3 inline-block rounded-xl bg-alert/15 px-3 py-1 text-sm font-semibold text-alert">
          {t("archivedBadge")}
        </p>
      )}

      {parcel.rotationAlert && !isArchived && <AlertBanner parcel={parcel} />}

      <dl className="mt-4 divide-y divide-line border-y border-line">
        <Fact label={t("areaLabel")}>
          <span className="text-2xl font-bold tracking-tight tabular-nums rtl:tracking-normal">
            {t("area", { area })}
          </span>
        </Fact>
        {crop && <CropDate parcel={parcel} />}
        <Fact label={t("soil")}>
          <span className="flex flex-wrap items-center justify-end gap-x-3">
            {tSoils(soilType)}
            {(parcel.soil || (isManager && !isArchived)) && (
              <Link
                href={`/parcelles/${id}/sol`}
                className="-my-2.5 inline-flex min-h-11 items-center text-lime underline-offset-4 hover:underline"
              >
                {parcel.soil ? (
                  <SoilBadge level={parcel.soil.level} />
                ) : (
                  t("analyseSoil")
                )}
              </Link>
            )}
          </span>
        </Fact>
        <Fact label={t("health")}>
          <Link
            href={`/parcelles/${id}/sante`}
            className="-my-2.5 inline-flex min-h-11 items-center underline-offset-4 hover:underline"
          >
            <HealthBadge health={parcel.health} />
          </Link>
        </Fact>
        {!isArchived && (
          <Fact label={t("weather")}>
            <ParcelWeatherLink id={id} />
          </Fact>
        )}
        <Fact label={t("tasks")}>
          <Link
            href={`/parcelles/${id}/travaux`}
            className="-my-2.5 inline-flex min-h-11 items-center text-lime underline-offset-4 hover:underline"
          >
            {taskCount > 0
              ? tTasks("summary", { count: taskCount })
              : t("seeTasks")}
          </Link>
        </Fact>
        <Fact label={t("harvests")}>
          <Link
            href={`/parcelles/${id}/recoltes`}
            className={`-my-2.5 inline-flex min-h-11 items-center underline-offset-4 hover:underline ${parcel.dar ? "text-alert" : "text-lime"}`}
          >
            {parcel.dar
              ? t("harvestFrom", { day: showDay(parcel.dar.endDate) })
              : t("seeHarvests")}
          </Link>
        </Fact>
        <Fact label={t("irrigation")}>{tIrrigation(irrigationSystem)}</Fact>
        <Fact label={t("rotation")}>
          <Link
            href={`/parcelles/${id}/rotation`}
            className="-my-2.5 inline-flex min-h-11 items-center gap-2.5 text-lime underline-offset-4 hover:underline"
          >
            <MiniStrip parcel={parcel} />
            {t("seasons", { count: parcel.seasons.length })}
          </Link>
        </Fact>
      </dl>
      {crop && is3D && (
        <p className="mt-3 text-sm text-pretty text-muted">
          {t("illustration")}
        </p>
      )}

      {isManager && (
        <div className="mt-4">
          {isArchived ? <Restore id={id} /> : <Actions id={id} />}
        </div>
      )}
    </article>
  );
}

function CropDate({ parcel }: { parcel: Parcel }) {
  const t = useTranslations("Parcels");
  const format = useFormatter();
  const { crops } = useFarmMap();
  const { code, sowingDate } = parcel.crop!;
  // The day of the parcel, not the one of the time zone of the browser.
  const date = new Date(`${sowingDate}T00:00:00Z`);
  const [isPlanned] = useState(() => date.getTime() > Date.now());
  const label = isPlanned
    ? "sowing.planned"
    : crops.find((crop) => crop.code === code)?.isPerennial
      ? "planting"
      : "sowing.past";

  return (
    <Fact label={t(label)}>
      {format.dateTime(date, {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })}
    </Fact>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="text-end font-semibold">{children}</dd>
    </div>
  );
}

function Actions({ id }: { id: string }) {
  const t = useTranslations("Parcels");
  const [isAsking, setIsAsking] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();

  if (!isAsking) {
    return (
      <div className="grid grid-cols-2 gap-3">
        <Link
          href={`/parcelles/${id}/modifier`}
          className={buttonStyle("primary")}
        >
          {t("edit")}
        </Link>
        <Button variant="outline" onClick={() => setIsAsking(true)}>
          {t("archive")}
        </Button>
      </div>
    );
  }
  return (
    <div
      role="group"
      aria-label={t("archiveQuestion")}
      className="animate-reveal space-y-3"
    >
      <div>
        <p className="font-semibold">{t("archiveQuestion")}</p>
        <p className="text-sm text-pretty text-muted">{t("archiveHint")}</p>
      </div>
      <FormAlert code={errorCode} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" autoFocus onClick={() => setIsAsking(false)}>
          {t("keep")}
        </Button>
        <Button
          pending={isPending}
          onClick={() =>
            startTransition(async () => setErrorCode(await archiveParcel(id)))
          }
        >
          {t("archive")}
        </Button>
      </div>
    </div>
  );
}

export function Restore({ id }: { id: string }) {
  const t = useTranslations("Parcels");
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();

  return (
    <div className="space-y-3">
      <FormAlert code={errorCode} />
      <Button
        pending={isPending}
        onClick={() =>
          startTransition(async () => setErrorCode(await restoreParcel(id)))
        }
      >
        {t("restore")}
      </Button>
    </div>
  );
}
