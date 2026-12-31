"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { stockLot } from "@/app/harvest-actions";
import { Fact } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { useCropName } from "@/components/parcels/use-crop-name";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { ItemChoice, useItemChoice } from "@/components/stock/item-choice";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import { useShowPlace } from "@/components/tasks/task-sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HarvestLotDetail } from "@/lib/api";
import { BrokenDarNotice, MissingLot } from "./parts";

type StockLotProps = { lot: HarvestLotDetail | null; today: string };

export function StockLot({ lot, today }: StockLotProps) {
  const { parcels } = useFarmMap();
  const isOpen = parcels.some(
    ({ id, isArchived }) => id === lot?.parcelId && !isArchived,
  );
  return lot && isOpen ? (
    <Form key={lot.id} lot={lot} today={today} />
  ) : (
    <MissingLot />
  );
}

/** A part of the lot, or all of it, becomes feed. */
function Form({ lot, today }: { lot: HarvestLotDetail; today: string }) {
  const t = useTranslations("ProductForm");
  const tStock = useTranslations("Stock");
  const cropName = useCropName();
  const { user } = useFarmMap();
  const { showQuantity, showMoney } = useAmounts();
  const { state, isPending, fieldErrors, formProps } = useForm(stockLot);
  const { id, parcelId, costPerKg, brokenDar } = lot;
  // Three decimals, as in the database.
  const left = Math.round((lot.quantityKg - lot.stockedKg) * 1000) / 1000;
  const choice = useItemChoice("FEED", lot.stockEntries.at(-1)?.itemId);
  const [quantity, setQuantity] = useState(String(left));
  const [cost, setCost] = useState(String(costPerKg ?? ""));
  const isManager = user.role === "MANAGER";
  const unit = choice.item?.unit ?? "KG";
  useShowPlace({ parcelId, herdId: null });

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("harvestTitle")}
        subtitle={[
          cropName(lot.cropCode),
          t("left", { quantity: showQuantity(left, "KG") }),
        ].join(" · ")}
        exit={`/recoltes/${id}`}
        exitLabel={t("cancel")}
      />
      {brokenDar && <BrokenDarNotice dar={brokenDar} />}
      {!isManager && choice.items.length === 0 ? (
        <p className="text-pretty text-muted">{t("askManager.FEED")}</p>
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="id" value={id} />
          <ItemChoice
            choice={choice}
            newName={cropName(lot.cropCode)}
            fieldErrors={fieldErrors}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("quantity")}
              name="quantityKg"
              type="number"
              inputMode="decimal"
              step={0.001}
              required
              min={0.001}
              max={Math.min(left, 1_000_000)}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              error={
                fieldErrors.quantityKg &&
                (Number(quantity) > left
                  ? t("errors.tooMuch", { quantity: showQuantity(left, "KG") })
                  : t("errors.quantity"))
              }
              adornment={<Suffix>kg</Suffix>}
            />
            <Field
              label={t("date")}
              name="date"
              type="date"
              required
              min={lot.harvestDate}
              max={today}
              defaultValue={today}
              error={fieldErrors.date && t("errors.date")}
            />
          </div>
          {unit !== "KG" && (
            <Field
              label={t("itemQuantity")}
              name="itemQuantity"
              type="number"
              inputMode="decimal"
              step={0.001}
              required
              min={0.001}
              max={1_000_000}
              error={fieldErrors.itemQuantity && t("errors.quantity")}
              adornment={<Suffix>{tStock(`unitNames.${unit}`)}</Suffix>}
            />
          )}
          {isManager && (
            <>
              <Field
                label={t("costPerKg")}
                name="costPerKg"
                type="number"
                inputMode="decimal"
                step={0.01}
                min={0}
                max={100_000}
                required
                value={cost}
                onChange={(event) => setCost(event.target.value)}
                error={fieldErrors.costPerKg && t("errors.price")}
                adornment={
                  <Suffix>
                    {tStock("moneyPerUnit", { amount: "DH", unit: "kg" })}
                  </Suffix>
                }
              />
              <p className="text-sm text-pretty text-muted">
                {costPerKg
                  ? t("costHint", {
                      amount: tStock("moneyPerUnit", {
                        amount: showMoney(costPerKg),
                        unit: "kg",
                      }),
                    })
                  : t("noCostHint")}
              </p>
              {quantity && cost && (
                <dl className="border-y border-line">
                  <Fact label={t("total")}>
                    {showMoney(Number(quantity) * Number(cost))}
                  </Fact>
                </dl>
              )}
            </>
          )}
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "save")}
          </Button>
        </form>
      )}
    </div>
  );
}
