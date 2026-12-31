"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { recordMovement } from "@/app/livestock-actions";
import { SaleNotice } from "@/components/animal-health/parts";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HerdDetail } from "@/lib/api";
import { Missing } from "./parts";
import { PriceField } from "./price-field";

const EXITS = ["SALE", "DEATH", "SLAUGHTER", "TRANSFER"] as const;
const ENTRIES = ["BIRTH", "PURCHASE", "INITIAL"] as const;
type MovementType = (typeof EXITS)[number] | (typeof ENTRIES)[number];

type MovementFormProps = {
  herd: HerdDetail | null;
  /** Already chosen, when coming from its page. */
  animalId?: string;
  today: string;
};

export function MovementForm({ herd, ...props }: MovementFormProps) {
  return herd ? <Form herd={herd} {...props} /> : <Missing what="herd" />;
}

function Form({
  herd,
  animalId,
  today,
}: MovementFormProps & { herd: HerdDetail }) {
  const t = useTranslations("MovementForm");
  const tLivestock = useTranslations("Livestock");
  const { herds, user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(recordMovement);
  const isBatch = herd.tracking === "BATCH";
  // The other animals of the farm that this herd can be mixed with.
  const targets = herds.filter(
    ({ id, species, tracking }) =>
      id !== herd.id && species === herd.species && tracking === herd.tracking,
  );
  const types: MovementType[] = [
    ...EXITS.filter((type) => type !== "TRANSFER" || targets.length > 0),
    ...(isBatch ? ENTRIES : []),
  ].filter(
    (type) => user.role === "MANAGER" || type === "BIRTH" || type === "DEATH",
  );
  const [chosen, setType] = useState<MovementType | "">(
    types.length === 1 ? types[0] : "",
  );
  const [quantity, setQuantity] = useState("");
  const [checked, setChecked] = useState(animalId ? 1 : 0);
  const hasPrice = ["PURCHASE", "SALE", "SLAUGHTER"].includes(chosen);
  const active = herd.animals.filter(({ status }) => status === "ACTIVE");
  const exit = animalId
    ? `/elevage/troupeaux/${herd.id}/animaux/${animalId}`
    : `/elevage/troupeaux/${herd.id}`;

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(isBatch ? "title" : "leaveTitle")}
        subtitle={`${herd.name} · ${tLivestock("animals", { count: herd.headcount })}`}
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="herdId" value={herd.id} />
        <div className="grid grid-cols-2 gap-3">
          <SelectField
            isNarrow
            label={t("type")}
            name="type"
            required
            value={chosen}
            onChange={(event) => setType(event.target.value as MovementType)}
            error={fieldErrors.type && t("errors.required")}
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {types.map((type) => (
              <option key={type} value={type}>
                {tLivestock(`movements.${type}`)}
              </option>
            ))}
          </SelectField>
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
        {chosen === "TRANSFER" && (
          <SelectField
            label={t("target")}
            name="toHerdId"
            required
            defaultValue={targets.length === 1 ? targets[0].id : ""}
            error={fieldErrors.toHerdId && t("errors.required")}
          >
            <option value="" disabled>
              {t("choose")}
            </option>
            {targets.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
        )}
        {isBatch ? (
          <Field
            label={t("quantity")}
            name="quantity"
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={1_000_000}
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            error={fieldErrors.quantity && t("errors.quantity")}
          />
        ) : (
          <fieldset>
            <div className="mb-1 flex items-center justify-between gap-3">
              <legend className="float-start font-semibold">
                {t("animals")}
              </legend>
              {fieldErrors.animalIds && (
                <p role="alert" className="text-sm text-alert">
                  {t("errors.animals")}
                </p>
              )}
            </div>
            <ul
              onChange={({ currentTarget }) =>
                setChecked(currentTarget.querySelectorAll(":checked").length)
              }
              className="max-h-52 overflow-y-auto rounded-2xl border border-field bg-surface p-1.5"
            >
              {active.map(({ id, tagNumber, name }) => (
                <li key={id}>
                  <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 transition-colors duration-200 hover:bg-line/50 has-checked:text-lime">
                    <input
                      type="checkbox"
                      name="animalIds"
                      value={id}
                      defaultChecked={id === animalId}
                      className="size-5 accent-lime"
                    />
                    <span className="truncate font-semibold">
                      {[tagNumber, name].filter(Boolean).join(" · ")}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {hasPrice && user.role === "MANAGER" && (
          <PriceField
            isPurchase={chosen === "PURCHASE"}
            animals={isBatch ? Number(quantity) : checked}
            error={fieldErrors.amount}
          />
        )}
        <Field
          label={t("notes")}
          name="notes"
          autoComplete="off"
          maxLength={300}
          placeholder={t("optional")}
        />
        {(chosen === "SALE" || chosen === "SLAUGHTER") && (
          <SaleNotice herdId={herd.id} />
        )}
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : "save")}
        </Button>
      </form>
    </div>
  );
}
