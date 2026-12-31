"use client";

import { useTranslations } from "next-intl";
import { collectManure } from "@/app/stock-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { ItemChoice, useItemChoice } from "@/components/stock/item-choice";
import { Suffix } from "@/components/stock/item-form";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HerdDetail } from "@/lib/api";
import { Missing } from "./parts";

type ManureFormProps = { herd: HerdDetail | null; today: string };

export function ManureForm({ herd, today }: ManureFormProps) {
  return herd ? (
    <Form key={herd.id} herd={herd} today={today} />
  ) : (
    <Missing what="herd" />
  );
}

/** Kept as a fertilizer: a task spreads it on a parcel later. */
function Form({ herd, today }: { herd: HerdDetail; today: string }) {
  const t = useTranslations("ProductForm");
  const tStock = useTranslations("Stock");
  const { stock, user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(collectManure);
  const manureName = t("manure");
  const known = stock.find(
    ({ name, category, isArchived }) =>
      category === "FERTILIZER" &&
      !isArchived &&
      name.toLocaleLowerCase().includes(manureName.toLocaleLowerCase()),
  );
  const choice = useItemChoice("FERTILIZER", known?.id);
  const isManager = user.role === "MANAGER";
  const unitName = tStock(`unitNames.${choice.item?.unit ?? "KG"}`);

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("manureTitle")}
        subtitle={herd.name}
        exit={`/elevage/troupeaux/${herd.id}`}
        exitLabel={t("cancel")}
      />
      {!isManager && choice.items.length === 0 ? (
        <p className="text-pretty text-muted">{t("askManager.FERTILIZER")}</p>
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="herdId" value={herd.id} />
          <ItemChoice
            choice={choice}
            newName={manureName}
            fieldErrors={fieldErrors}
          />
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("quantity")}
              name="quantity"
              type="number"
              inputMode="decimal"
              step={0.001}
              required
              min={0.001}
              max={1_000_000}
              error={fieldErrors.quantity && t("errors.quantity")}
              adornment={<Suffix>{unitName}</Suffix>}
            />
            <Field
              label={t("date")}
              name="date"
              type="date"
              required
              min="1950-01-01"
              max={today}
              defaultValue={today}
              error={fieldErrors.date && t("errors.date")}
            />
          </div>
          {isManager && (
            <Field
              label={t("value")}
              name="unitCost"
              type="number"
              inputMode="decimal"
              step={0.01}
              min={0}
              max={100_000}
              placeholder={t("optional")}
              error={fieldErrors.unitCost && t("errors.price")}
              adornment={
                <Suffix>
                  {tStock("moneyPerUnit", { amount: "DH", unit: unitName })}
                </Suffix>
              }
            />
          )}
          <p className="text-sm text-pretty text-muted">
            {isManager && `${t("valueHint")} `}
            {t("spreadHint")}
          </p>
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "save")}
          </Button>
        </form>
      )}
    </div>
  );
}
