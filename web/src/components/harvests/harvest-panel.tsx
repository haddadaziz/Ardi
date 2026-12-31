"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import type { Dar, HarvestLot, Parcel } from "@/lib/api";
import { DarNotice, LotRow } from "./parts";

/** Every lot of the farm, after the parcels that cannot be harvested yet. */
export function HarvestPanel({ lots }: { lots: HarvestLot[] }) {
  const t = useTranslations("Harvests");
  const tLots = useTranslations("AnimalLots");
  const { parcels, herds } = useFarmMap();
  const blocked = parcels
    .flatMap(({ dar, isArchived, ...parcel }) =>
      dar && !isArchived ? { ...parcel, dar } : [],
    )
    .toSorted((a, b) => a.dar.endDate.localeCompare(b.dar.endDate));

  return (
    <div className="animate-rise space-y-4">
      <div className="space-y-4 px-5">
        <PageHeading
          title={t("title")}
          subtitle={t("summary", { count: lots.length })}
        />
        <div className="flex flex-wrap gap-3 *:grow *:whitespace-nowrap">
          <Link href="/recoltes/nouvelle" className={buttonStyle("primary")}>
            {t("declare")}
          </Link>
          {herds.length > 0 && (
            <Link href="/elevage/lots" className={buttonStyle("outline")}>
              {tLots("seeAll")}
            </Link>
          )}
        </div>
      </div>
      <div className="space-y-3 px-2">
        {blocked.length > 0 && (
          <section className="rounded-2xl bg-alert/10 py-2">
            <h2 className="px-3 pb-1 text-sm font-semibold text-alert">
              {t("blocked")}
            </h2>
            {blocked.map((parcel) => (
              <BlockedRow key={parcel.id} parcel={parcel} dar={parcel.dar} />
            ))}
          </section>
        )}
        {lots.length === 0 && (
          <p className="px-3 text-pretty text-muted">{t("empty")}</p>
        )}
        <Lots lots={lots} />
      </div>
    </div>
  );
}

function BlockedRow(props: { parcel: Pick<Parcel, "id" | "name">; dar: Dar }) {
  const { parcel, dar } = props;
  const t = useTranslations("Harvests");
  const showDay = useShowDay();
  const { point } = useFarmMap();
  return (
    <Link
      href={`/parcelles/${parcel.id}/recoltes`}
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && point(parcel.id)
      }
      onPointerLeave={() => point(null)}
      className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <span className="min-w-0 grow">
        <span className="block truncate font-semibold">{parcel.name}</span>
        <span className="block text-sm text-pretty wrap-anywhere text-muted">
          {t("treated", { title: dar.title, day: showDay(dar.treatedOn) })}
        </span>
      </span>
      <span className="max-w-2/5 shrink-0 text-end text-sm font-semibold text-pretty text-alert">
        {t("before", { day: showDay(dar.endDate) })}
      </span>
    </Link>
  );
}

/** What was harvested on a parcel, and whether it can be harvested now. */
export function ParcelHarvests(props: { id: string; lots: HarvestLot[] }) {
  const { id, lots } = props;
  const t = useTranslations("Harvests");
  const { parcels } = useFarmMap();
  const parcel = parcels.find((parcel) => parcel.id === id);
  if (!parcel) return <MissingParcel />;
  const { name, dar, isArchived } = parcel;
  return (
    <article className="animate-rise space-y-3">
      <div className="space-y-3 px-5">
        <RotationHeader
          title={t("title")}
          subtitle={t("summaryOf", { name })}
          exit={`/parcelles/${id}`}
          exitLabel={t("backToParcel")}
        />
        {!isArchived && dar && <DarNotice dar={dar} />}
        {!isArchived && (
          <Link
            href={`/recoltes/nouvelle?parcelle=${id}`}
            // Still possible for a harvest done before the treatment.
            className={buttonStyle(dar ? "outline" : "primary")}
          >
            {t("declare")}
          </Link>
        )}
      </div>
      <div className="space-y-3 px-2">
        {lots.length === 0 && (
          <p className="px-3 text-muted">{t("emptyParcel")}</p>
        )}
        <Lots lots={lots} />
      </div>
    </article>
  );
}

/** Under the farming year in which they were harvested. */
function Lots({ lots }: { lots: HarvestLot[] }) {
  const t = useTranslations("Harvests");
  return [...new Set(lots.map(({ season }) => season))].map((season) => (
    <section key={season}>
      <h2 className="px-3 pb-1 text-sm text-muted">
        {t("season", { season })}
      </h2>
      <Rows
        rows={lots
          .filter((lot) => lot.season === season)
          .map((lot) => (
            <li key={lot.id}>
              <LotRow lot={lot} />
            </li>
          ))}
      />
    </section>
  ));
}
