"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { removeAnimalLot } from "@/app/harvest-actions";
import { useYield } from "@/components/herd-production/parts";
import { Fact, linkStyle, Remove } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { useAmounts } from "@/components/stock/use-amounts";
import { useShowPlace } from "@/components/tasks/task-sheet";
import { buttonStyle } from "@/components/ui/button";
import type { AnimalLot } from "@/lib/api";
import {
  BrokenWithdrawalNotice,
  MissingAnimalLot,
  useLotOrigin,
  useUnitPrice,
} from "./parts";

export function AnimalLotSheet({ lot }: { lot: AnimalLot | null }) {
  return lot ? <Sheet key={lot.id} lot={lot} /> : <MissingAnimalLot />;
}

function Sheet({ lot }: { lot: AnimalLot }) {
  const t = useTranslations("AnimalLots");
  const showDay = useShowDay();
  const { showMoney } = useAmounts();
  const { showAmount } = useYield(lot.type);
  const showPrice = useUnitPrice(lot.type);
  const { user } = useFarmMap();
  const { herd, product } = useLotOrigin()(lot);
  const { id, herdId, type, firstDay, lastDay, brokenWithdrawal, value } = lot;
  const { estimatedPricePerUnit, actualPricePerUnit } = lot;
  useShowPlace({ parcelId: null, herdId });

  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={product}
        subtitle={lot.lotCode}
        exit="/elevage/lots"
        exitLabel={t("back")}
      />
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <p className="text-4xl font-bold tracking-tight text-lime tabular-nums rtl:tracking-normal">
          {showAmount(lot.quantity)}
        </p>
        <Link
          href={`/elevage/lots/${id}/modifier`}
          className={`${linkStyle} font-semibold`}
        >
          {t("edit")}
        </Link>
      </div>
      {brokenWithdrawal && <BrokenWithdrawalNotice care={brokenWithdrawal} />}
      <dl className="divide-y divide-line border-y border-line">
        <Fact label={t("herd")}>
          <Link
            href={`/elevage/troupeaux/${herdId}/production`}
            className={linkStyle}
          >
            {herd?.name}
          </Link>
        </Fact>
        <Fact label={t(`days.${type}`)}>
          {firstDay === lastDay
            ? t("day", { day: showDay(firstDay) })
            : t("range", { from: showDay(firstDay), to: showDay(lastDay) })}
        </Fact>
        <Fact label={t("quality")}>{lot.qualityGrade}</Fact>
        <Fact label={t("withdrawal")}>
          <span className={brokenWithdrawal ? "text-alert" : "text-lime"}>
            {t(brokenWithdrawal ? "notRespected" : "respected")}
          </span>
        </Fact>
        {estimatedPricePerUnit !== null && (
          <Fact label={t("estimatedPrice")}>
            {showPrice(estimatedPricePerUnit)}
          </Fact>
        )}
        {actualPricePerUnit !== null && (
          <Fact label={t("actualPrice")}>{showPrice(actualPricePerUnit)}</Fact>
        )}
      </dl>
      {value !== null && (
        <p className="flex items-baseline justify-between gap-3">
          <span className="text-muted">
            {t(actualPricePerUnit === null ? "estimatedValue" : "value")}
          </span>
          <span className="text-2xl font-bold text-lime tabular-nums">
            {showMoney(value)}
          </span>
        </p>
      )}
      <Link href={`/elevage/lots/${id}/qr`} className={buttonStyle("primary")}>
        {t("qr")}
      </Link>
      {user.role === "MANAGER" && (
        <Remove
          isSmall
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeAnimalLot(id)}
        />
      )}
    </article>
  );
}
