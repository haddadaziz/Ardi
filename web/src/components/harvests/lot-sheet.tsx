"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { removeLot } from "@/app/harvest-actions";
import { Fact, linkStyle, Remove } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { useCropName } from "@/components/parcels/use-crop-name";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { useAmounts } from "@/components/stock/use-amounts";
import { useShowPlace } from "@/components/tasks/task-sheet";
import { buttonStyle } from "@/components/ui/button";
import type { HarvestLotDetail } from "@/lib/api";
import { BrokenDarNotice, MissingLot } from "./parts";

export function LotSheet({ lot }: { lot: HarvestLotDetail | null }) {
  return lot ? <Sheet key={lot.id} lot={lot} /> : <MissingLot />;
}

function Sheet({ lot }: { lot: HarvestLotDetail }) {
  const t = useTranslations("Harvests");
  const tStock = useTranslations("Stock");
  const cropName = useCropName();
  const showDay = useShowDay();
  const { showQuantity, showMoney } = useAmounts();
  const { parcels, user } = useFarmMap();
  const { id, lotCode, parcelId, cropCode, brokenDar, value } = lot;
  const { estimatedPricePerKg, actualPricePerKg, stockEntries } = lot;
  const hasMore = lot.stockedKg < lot.quantityKg;
  const parcel = parcels.find(({ id }) => id === parcelId);
  const isArchived = parcel?.isArchived ?? false;
  useShowPlace({ parcelId, herdId: null });
  const showPrice = (price: number) =>
    tStock("moneyPerUnit", { amount: showMoney(price), unit: "kg" });

  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={cropName(cropCode)}
        subtitle={lotCode}
        exit="/recoltes"
        exitLabel={t("back")}
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-4xl font-bold tracking-tight text-lime tabular-nums rtl:tracking-normal">
          {showQuantity(lot.quantityKg, "KG")}
        </p>
        {!isArchived && (
          <Link
            href={`/recoltes/${id}/modifier`}
            className={`${linkStyle} font-semibold`}
          >
            {t("edit")}
          </Link>
        )}
      </div>
      {brokenDar && <BrokenDarNotice dar={brokenDar} />}
      <dl className="divide-y divide-line border-y border-line">
        <Fact label={t("parcel")}>
          <Link href={`/parcelles/${parcelId}`} className={linkStyle}>
            {parcel?.name}
          </Link>
        </Fact>
        <Fact label={t("date")}>{showDay(lot.harvestDate)}</Fact>
        <Fact label={t("quality")}>{lot.qualityGrade}</Fact>
        <Fact label={t("dar")}>
          <span className={brokenDar ? "text-alert" : "text-lime"}>
            {t(brokenDar ? "notRespected" : "respected")}
          </span>
        </Fact>
        {estimatedPricePerKg !== null && (
          <Fact label={t("estimatedPrice")}>
            {showPrice(estimatedPricePerKg)}
          </Fact>
        )}
        {actualPricePerKg !== null && (
          <Fact label={t("actualPrice")}>{showPrice(actualPricePerKg)}</Fact>
        )}
        {stockEntries.map((entry) => (
          <Fact key={entry.id} label={t("stocked")}>
            <Link href={`/stocks/${entry.itemId}`} className={linkStyle}>
              {t("stockedIn", {
                quantity: showQuantity(entry.quantityKg, "KG"),
                item: entry.itemName,
              })}
            </Link>
          </Fact>
        ))}
      </dl>
      {value !== null && (
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-muted">
            {t(actualPricePerKg === null && hasMore ? "estimatedValue" : "value")}
          </span>
          <span className="text-2xl font-bold text-lime tabular-nums">
            {showMoney(value)}
          </span>
        </p>
      )}
      <Link href={`/recoltes/${id}/qr`} className={buttonStyle("primary")}>
        {t("qr")}
      </Link>
      {hasMore && !isArchived && (
        <Link href={`/recoltes/${id}/stock`} className={buttonStyle("outline")}>
          {t("toStock")}
        </Link>
      )}
      {user.role === "MANAGER" && !isArchived && (
        <Remove
          isSmall
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeLot(id)}
        />
      )}
    </article>
  );
}
