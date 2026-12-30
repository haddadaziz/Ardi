"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { saveLot } from "@/app/harvest-actions";
import { useFarmMap } from "@/components/map/map-context";
import { useCropName } from "@/components/parcels/use-crop-name";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Suffix } from "@/components/stock/item-form";
import { useAmounts } from "@/components/stock/use-amounts";
import { useShowPlace } from "@/components/tasks/task-sheet";
import { Button, buttonStyle } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { HarvestLot } from "@/lib/api";
import { cropOn, isBlockedOn } from "@/lib/harvests";
import { DarNotice, MissingLot } from "./parts";

type LotFormProps = {
  lot?: HarvestLot;
  today: string;
  /** From the page that opened the form. */
  start?: { parcelId?: string; day?: string };
};

export function EditLot(props: { lot: HarvestLot | null; today: string }) {
  const { lot, today } = props;
  const { parcels } = useFarmMap();
  const isOpen = parcels.some(
    ({ id, isArchived }) => id === lot?.parcelId && !isArchived,
  );
  return lot && isOpen ? (
    <LotForm key={lot.id} lot={lot} today={today} />
  ) : (
    <MissingLot />
  );
}

/** Says at once when the interval of a treatment is not over. The API checks it again. */
export function LotForm({ lot, today, start }: LotFormProps) {
  const t = useTranslations("HarvestForm");
  const tStock = useTranslations("Stock");
  const cropName = useCropName();
  const { showMoney } = useAmounts();
  const { parcels, user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveLot);
  const fields = parcels.filter(({ isArchived }) => !isArchived);
  const asked = lot?.parcelId ?? start?.parcelId;
  const [parcelId, setParcelId] = useState(
    fields.find(({ id }) => id === asked)?.id ??
      (fields.length === 1 ? fields[0].id : ""),
  );
  const [day, setDay] = useState(lot?.harvestDate ?? start?.day ?? today);
  const [quantity, setQuantity] = useState(String(lot?.quantityKg ?? ""));
  const [estimated, setEstimated] = useState(
    String(lot?.estimatedPricePerKg ?? ""),
  );
  const [actual, setActual] = useState(String(lot?.actualPricePerKg ?? ""));
  const parcel = fields.find(({ id }) => id === parcelId);
  const crop = parcel && day ? cropOn(parcel, day) : undefined;
  // A lot marked since its declaration can still receive its price.
  const dar =
    parcel?.dar && day !== lot?.harvestDate && isBlockedOn(parcel.dar, day)
      ? parcel.dar
      : null;
  const price = actual || estimated;
  const exit = lot ? `/recoltes/${lot.id}` : "/recoltes";
  useShowPlace({ parcelId: parcelId || null, herdId: null });

  if (fields.length === 0) {
    return (
      <div className="animate-rise space-y-4 px-5">
        <RotationHeader
          title={t("title")}
          subtitle={t("nowhere")}
          exit={exit}
          exitLabel={t("cancel")}
        />
        <Link href="/" className={buttonStyle("primary")}>
          {t("openMap")}
        </Link>
      </div>
    );
  }
  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(lot ? "editTitle" : "title")}
        subtitle={
          lot ? [lot.lotCode, parcel?.name].join(" · ") : t("subtitle")
        }
        exit={exit}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        {lot && <input type="hidden" name="id" value={lot.id} />}
        <div className={lot ? "" : "grid grid-cols-2 gap-3"}>
          {!lot && (
            <SelectField
              isNarrow
              label={t("parcel")}
              name="parcelId"
              required
              value={parcelId}
              onChange={(event) => setParcelId(event.target.value)}
              error={fieldErrors.parcelId && t("errors.required")}
            >
              <option value="" disabled>
                {t("choose")}
              </option>
              {fields.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </SelectField>
          )}
          <Field
            label={t("date")}
            name="harvestDate"
            type="date"
            required
            min="1950-01-01"
            max={today}
            value={day}
            onChange={(event) => setDay(event.target.value)}
            error={fieldErrors.harvestDate && t("errors.date")}
          />
        </div>
        {dar ? (
          <DarNotice dar={dar} />
        ) : (
          <>
            {parcel && day && (
              <p
                aria-live="polite"
                className={`text-sm text-pretty ${crop ? "text-muted" : "text-alert"}`}
              >
                {crop ? t("crop", { crop: cropName(crop) }) : t("noCrop")}
              </p>
            )}
            <div className="grid grid-cols-[3fr_2fr] gap-3">
              <Field
                label={t("quantity")}
                name="quantityKg"
                type="number"
                inputMode="decimal"
                step={0.001}
                required
                min={0.001}
                max={100_000_000}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                error={fieldErrors.quantityKg && t("errors.quantity")}
                adornment={<Suffix>kg</Suffix>}
              />
              <SelectField
                isNarrow
                label={t("quality")}
                name="qualityGrade"
                defaultValue={lot?.qualityGrade ?? "A"}
                error={fieldErrors.qualityGrade && t("errors.required")}
              >
                {(["A", "B", "C"] as const).map((grade) => (
                  <option key={grade} value={grade}>
                    {grade}
                  </option>
                ))}
              </SelectField>
            </div>
            {user.role === "MANAGER" && (
              <div className="grid grid-cols-2 gap-3">
                {(
                  [
                    ["estimatedPrice", estimated, setEstimated],
                    ["actualPrice", actual, setActual],
                  ] as const
                ).map(([key, value, setValue]) => (
                  <Field
                    key={key}
                    label={t(key)}
                    name={`${key}PerKg`}
                    type="number"
                    inputMode="decimal"
                    step={0.01}
                    min={0}
                    max={100_000}
                    placeholder={t("optional")}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    error={fieldErrors[`${key}PerKg`] && t("errors.price")}
                    adornment={
                      <Suffix>
                        {tStock("moneyPerUnit", { amount: "DH", unit: "kg" })}
                      </Suffix>
                    }
                  />
                ))}
              </div>
            )}
            {quantity && price && (
              <p className="animate-reveal text-end text-sm text-muted tabular-nums">
                {t("value", {
                  amount: showMoney(Number(quantity) * Number(price)),
                })}
              </p>
            )}
            {/* A day without a crop is already told above. */}
            <FormAlert
              code={isPending || !crop ? undefined : state.errorCode}
            />
            <Button type="submit" pending={isPending}>
              {t(isPending ? "saving" : lot ? "save" : "create")}
            </Button>
          </>
        )}
      </form>
    </div>
  );
}
