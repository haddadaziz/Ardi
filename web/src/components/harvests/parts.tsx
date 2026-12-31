"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { useCropName } from "@/components/parcels/use-crop-name";
import { useAmounts } from "@/components/stock/use-amounts";
import { DayMark } from "@/components/tasks/parts";
import { buttonStyle } from "@/components/ui/button";
import { Details } from "@/components/ui/details";
import type { Dar, HarvestLot } from "@/lib/api";
import { daysBetween } from "@/lib/days";

export function MissingLot() {
  const t = useTranslations("Harvests");
  return (
    <div className="animate-rise space-y-4 px-5">
      <PageHeading title={t("missing")} subtitle={t("missingHint")} />
      <Link href="/recoltes" className={buttonStyle("outline")}>
        {t("back")}
      </Link>
    </div>
  );
}

const alertStyle =
  "rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty";

/** Why the parcel cannot be harvested, and until when. */
export function DarNotice({ dar }: { dar: Dar }) {
  const t = useTranslations("Harvests");
  const showDay = useShowDay();
  const { title, treatedOn, endDate } = dar;
  return (
    <div role="status" className={`animate-reveal ${alertStyle}`}>
      <p className="text-base font-semibold text-alert">
        {t("notice", { day: showDay(endDate) })}
      </p>
      <p>
        {t("noticeReason", {
          title,
          treatedOn: showDay(treatedOn),
          count: daysBetween(treatedOn, endDate),
        })}
      </p>
      <TreatmentLink dar={dar} />
    </div>
  );
}

/** On a lot declared before its treatment was written down. */
export function BrokenDarNotice({ dar }: { dar: Dar }) {
  const t = useTranslations("Harvests");
  const showDay = useShowDay();
  return (
    <div className={alertStyle}>
      <p>
        {t("brokenDar", {
          title: dar.title,
          treatedOn: showDay(dar.treatedOn),
          endDate: showDay(dar.endDate),
        })}
      </p>
      <TreatmentLink dar={dar} />
    </div>
  );
}

function TreatmentLink({ dar }: { dar: Dar }) {
  const t = useTranslations("Harvests");
  return (
    <Link
      href={`/interventions/${dar.taskId}`}
      className="-mb-2 inline-flex min-h-11 items-center font-semibold underline-offset-4 hover:underline"
    >
      {t("seeTreatment")}
    </Link>
  );
}

/** A lot in a list, its day first. Pointing at it lights up its parcel. */
export function LotRow({ lot }: { lot: HarvestLot }) {
  const t = useTranslations("Harvests");
  const cropName = useCropName();
  const { showQuantity } = useAmounts();
  const { parcels, point } = useFarmMap();
  const { id, lotCode, parcelId, cropCode, harvestDate, brokenDar } = lot;
  const parcel = parcels.find(({ id }) => id === parcelId);
  return (
    <Link
      href={`/recoltes/${id}`}
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && point(parcelId)
      }
      onPointerLeave={() => point(null)}
      className="flex min-h-11 items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <DayMark day={harvestDate} />
      <span className="min-w-0 grow">
        <span className="block truncate font-semibold">
          {cropName(cropCode)}
        </span>
        <span className="block text-sm text-muted">
          <Details parts={[parcel?.name, lotCode]} />
        </span>
      </span>
      <span className="shrink-0 text-end">
        <span className="block font-semibold tabular-nums">
          {showQuantity(lot.quantityKg, "KG")}
        </span>
        <span
          className={`block text-sm ${brokenDar ? "text-alert" : "text-muted"}`}
        >
          {brokenDar
            ? t("late")
            : t("grade", { grade: lot.qualityGrade })}
        </span>
      </span>
    </Link>
  );
}
