"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { Field, SelectField } from "@/components/ui/field";
import type { StockCategory, StockItem } from "@/lib/api";
import type { FieldErrors } from "@/lib/form-state";

/** Where something that the farm produced goes: in an item, or in a new one in kilos. */
export function useItemChoice(category: StockCategory, preferred?: string) {
  const { stock, user } = useFarmMap();
  const items = stock.filter(
    (item) => item.category === category && !item.isArchived,
  );
  const canCreate = user.role === "MANAGER";
  const [itemId, setItemId] = useState(
    () =>
      items.find(({ id }) => id === preferred)?.id ??
      (canCreate || items.length !== 1 ? "" : items[0].id),
  );
  const item = items.find(({ id }) => id === itemId);
  return { items, item, itemId, setItemId, canCreate };
}

type ItemChoiceProps = {
  choice: {
    items: StockItem[];
    itemId: string;
    setItemId: (id: string) => void;
    canCreate: boolean;
  };
  /** Proposed for a new item. */
  newName: string;
  fieldErrors: FieldErrors;
};

export function ItemChoice({ choice, newName, fieldErrors }: ItemChoiceProps) {
  const t = useTranslations("ProductForm");
  const { items, itemId, setItemId, canCreate } = choice;
  return (
    <>
      {items.length > 0 && (
        <SelectField
          label={t("item")}
          name="itemId"
          required={!canCreate}
          value={itemId}
          onChange={(event) => setItemId(event.target.value)}
          error={fieldErrors.itemId && t("errors.required")}
        >
          <option value="" disabled={!canCreate}>
            {t(canCreate ? "newItem" : "choose")}
          </option>
          {items.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
      )}
      {canCreate && !itemId && (
        <Field
          label={t("name")}
          name="name"
          autoComplete="off"
          required
          minLength={2}
          maxLength={80}
          defaultValue={newName}
          error={
            fieldErrors.name &&
            t(fieldErrors.name === "taken" ? "errors.taken" : "errors.name")
          }
        />
      )}
    </>
  );
}
