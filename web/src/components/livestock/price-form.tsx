"use client";

import { useTranslations } from "next-intl";
import { priceMovement } from "@/app/livestock-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HerdDetail, HerdMovement } from "@/lib/api";
import { Missing } from "./parts";
import { PriceField } from "./price-field";
import { useShowDay } from "./use-show-day";

/** Writes or corrects the price of a purchase, a sale or a slaughter. */
export function PriceForm(props: {
  herd: HerdDetail | null;
  movementId: string;
}) {
  const { herd, movementId } = props;
  const { user } = useFarmMap();
  const movement = herd?.movements.find(({ id }) => id === movementId);
  if (!herd || !movement || user.role !== "MANAGER" || !isTrade(movement))
    return <Missing what="movement" />;
  return <Form herd={herd} movement={movement} />;
}

export const isTrade = ({ type }: HerdMovement) =>
  ["PURCHASE", "SALE", "SLAUGHTER"].includes(type);

function Form(props: { herd: HerdDetail; movement: HerdMovement }) {
  const { herd, movement } = props;
  const t = useTranslations("AnimalPrice");
  const tLivestock = useTranslations("Livestock");
  const showDay = useShowDay();
  const { state, isPending, fieldErrors, formProps } = useForm(priceMovement);
  const { id, type, date, quantity, animalTag, amount } = movement;
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={[
          tLivestock(`movements.${type}`),
          animalTag ?? tLivestock("animals", { count: quantity }),
          showDay(date),
        ].join(" · ")}
        exit={`/elevage/troupeaux/${herd.id}`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herd.id} />
        <input type="hidden" name="id" value={id} />
        <PriceField
          isPurchase={type === "PURCHASE"}
          animals={quantity}
          amount={amount}
          error={fieldErrors.amount}
        />
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
    </div>
  );
}
