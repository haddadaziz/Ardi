"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { saveGrazing } from "@/app/livestock-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button, buttonStyle } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import { Missing } from "./parts";
import { useShowDay } from "./use-show-day";

/** Leads the herd to a parcel, to another one, or home. */
export function GrazingForm({ id, today }: { id: string; today: string }) {
  const t = useTranslations("GrazingForm");
  const showDay = useShowDay();
  const { herds, parcels } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveGrazing);
  const herd = herds.find((herd) => herd.id === id);
  if (!herd) return <Missing what="herd" />;

  const { grazing, name } = herd;
  const current = parcels.find(({ id }) => id === grazing?.parcelId);
  const others = parcels.filter(
    ({ id, isArchived }) => !isArchived && id !== current?.id,
  );
  const exit = `/elevage/troupeaux/${id}`;

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={
          grazing && current
            ? t("current", {
                herd: name,
                parcel: current.name,
                date: showDay(grazing.startDate),
              })
            : name
        }
        exit={exit}
        exitLabel={t("cancel")}
      />
      {others.length === 0 && !grazing ? (
        <>
          <p className="text-pretty text-muted">{t("noParcel")}</p>
          <Link href="/" className={buttonStyle("outline")}>
            {t("openMap")}
          </Link>
        </>
      ) : (
        <form {...formProps} className="space-y-3">
          <input type="hidden" name="herdId" value={id} />
          {grazing && (
            <input type="hidden" name="grazingId" value={grazing.id} />
          )}
          <SelectField
            label={t("where")}
            name="parcelId"
            required={!grazing}
            defaultValue=""
            error={fieldErrors.parcelId && t("required")}
          >
            <option value="" disabled={!grazing}>
              {t(grazing ? "home" : "choose")}
            </option>
            {others.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </SelectField>
          <Field
            label={t("date")}
            name="date"
            type="date"
            required
            min={grazing?.startDate ?? "1950-01-01"}
            max={today}
            defaultValue={today}
            error={fieldErrors.date && t("invalidDate")}
          />
          <FormAlert code={isPending ? undefined : state.errorCode} />
          <Button type="submit" pending={isPending}>
            {t(isPending ? "saving" : "save")}
          </Button>
        </form>
      )}
    </div>
  );
}
