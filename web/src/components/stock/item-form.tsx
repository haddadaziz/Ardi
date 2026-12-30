"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import {
  archiveStockItem,
  removeStockItem,
  saveStockItem,
} from "@/app/stock-actions";
import { Remove } from "@/components/livestock/parts";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { StockItemDetail, StockUnit } from "@/lib/api";
import { categories } from "./categories";
import { MissingItem } from "./parts";

const units: StockUnit[] = ["KG", "LITER", "BAG", "UNIT"];

export function EditItem({ item }: { item: StockItemDetail | null }) {
  return item && !item.isArchived ? (
    <ItemForm key={item.id} item={item} />
  ) : (
    <MissingItem />
  );
}

export function ItemForm({ item }: { item?: StockItemDetail }) {
  const t = useTranslations("StockItemForm");
  const tStock = useTranslations("Stock");
  const { state, isPending, fieldErrors, formProps } = useForm(saveStockItem);
  const [unit, setUnit] = useState<StockUnit | "">(item?.unit ?? "");
  const [quantity, setQuantity] = useState("");
  const unitName = unit && tStock(`unitNames.${unit}`);

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(item ? "editTitle" : "title")}
        subtitle={item?.name ?? t("subtitle")}
        exit={item ? `/stocks/${item.id}` : "/stocks"}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        {item && <input type="hidden" name="id" value={item.id} />}
        <Field
          label={t("name")}
          name="name"
          placeholder={t("namePlaceholder")}
          autoComplete="off"
          required
          minLength={2}
          maxLength={80}
          defaultValue={item?.name}
          error={
            fieldErrors.name &&
            t(fieldErrors.name === "taken" ? "errors.taken" : "errors.name")
          }
        />
        <div className={item ? "" : "grid grid-cols-2 gap-3"}>
          <SelectField
            isNarrow
            label={t("category")}
            name="category"
            required
            defaultValue={item?.category ?? ""}
            error={fieldErrors.category && t("errors.required")}
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {tStock(`categories.${category}`)}
              </option>
            ))}
          </SelectField>
          {!item && (
            <SelectField
              isNarrow
              label={t("unit")}
              name="unit"
              required
              value={unit}
              onChange={(event) => setUnit(event.target.value as StockUnit)}
              error={fieldErrors.unit && t("errors.required")}
            >
              <option value="" disabled>
                {t("choose")}
              </option>
              {units.map((unit) => (
                <option key={unit} value={unit}>
                  {t(`units.${unit}`)}
                </option>
              ))}
            </SelectField>
          )}
        </div>
        {!item && (
          <div className="grid grid-cols-2 gap-3">
            <Field
              label={t("quantity")}
              name="quantity"
              type="number"
              inputMode="decimal"
              step={0.001}
              min={0}
              max={1_000_000}
              placeholder={t("optional")}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              error={fieldErrors.quantity && t("errors.quantity")}
              adornment={<Suffix>{unitName}</Suffix>}
            />
            <Field
              label={t("price")}
              name="unitCost"
              type="number"
              inputMode="decimal"
              step={0.01}
              min={0}
              max={100_000}
              required={Number(quantity) > 0}
              error={fieldErrors.unitCost && t("errors.price")}
              adornment={
                <Suffix>
                  {unitName
                    ? tStock("moneyPerUnit", { amount: "DH", unit: unitName })
                    : "DH"}
                </Suffix>
              }
            />
          </div>
        )}
        <Field
          label={t("threshold")}
          name="lowStockThreshold"
          type="number"
          inputMode="decimal"
          step={0.001}
          required
          min={0}
          max={1_000_000}
          defaultValue={item?.lowStockThreshold}
          hint={t("thresholdHint")}
          error={fieldErrors.lowStockThreshold && t("errors.quantity")}
          adornment={<Suffix>{unitName}</Suffix>}
        />
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : item ? "save" : "create")}
        </Button>
      </form>
      {item &&
        (item.isRemovable ? (
          <Remove
            label={t("remove")}
            question={t("removeQuestion")}
            hint={t("removeHint")}
            action={() => removeStockItem(item.id)}
          />
        ) : (
          <Remove
            label={t("archive")}
            question={t("archiveQuestion")}
            hint={t("archiveHint")}
            action={() => archiveStockItem(item.id)}
          />
        ))}
    </div>
  );
}

/** The unit, at the end of a field. It covers the arrows of the browser. */
export function Suffix({ children }: { children: ReactNode }) {
  return (
    <span className="pointer-events-none absolute inset-y-1 end-3 flex items-center bg-surface ps-2 text-sm text-muted">
      {children}
    </span>
  );
}
