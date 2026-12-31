"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { createFarm, updateFarm } from "@/app/farm-actions";
import { AccountMenu } from "@/components/account-menu";
import { PageHeading } from "@/components/page-heading";
import { Caption, PortalView } from "@/components/portal-view";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Farm, Region, User } from "@/lib/api";
import { RegionMap } from "./region-map";
import { regions } from "./regions";

const types = ["INDIVIDUAL", "COOPERATIVE"] as const;

/** Creates the farm, or changes it. The map and the form choose the region together. */
export function FarmEditor({ user, farm }: { user: User; farm?: Farm }) {
  const t = useTranslations("Farm");
  const tRegions = useTranslations("Regions");
  const mode = farm ? "edit" : "create";
  const { state, isPending, fieldErrors, formProps } = useForm(
    farm ? updateFarm : createFarm,
  );
  const [name, setName] = useState(farm?.name ?? "");
  const [region, setRegion] = useState<Region | null>(farm?.region ?? null);
  const [pointed, setPointed] = useState<Region | null>(null);
  const named = pointed ?? region;
  // The map does not go through the form events that clear an error.
  const regionError = fieldErrors.region && !region;

  return (
    <PortalView
      scene={
        <RegionMap region={region} onSelect={setRegion} onPoint={setPointed} />
      }
      captionPlace="top"
      caption={
        <Caption
          title={name.trim() || t("mapTitle")}
          subtitle={named ? tRegions(named) : t("mapSubtitle")}
        />
      }
      corner={<AccountMenu user={user} />}
    >
      <div className="animate-rise lg:my-auto">
        <PageHeading
          title={t(`${mode}.title`)}
          subtitle={t(`${mode}.subtitle`)}
        />
        <form {...formProps} className="mt-gap space-y-gap">
          <Field
            label={t("name")}
            name="name"
            placeholder={t("namePlaceholder")}
            autoComplete="organization"
            required
            minLength={2}
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            error={fieldErrors.name && t("errors.name")}
          />
          <ChoiceField
            label={t("type")}
            name="type"
            options={types.map((type) => [type, t(`types.${type}`)])}
            defaultValue={farm?.type ?? "INDIVIDUAL"}
          />
          <SelectField
            label={t("region")}
            name="region"
            required
            value={region ?? ""}
            onChange={(event) => setRegion(event.target.value as Region)}
            error={regionError ? t("errors.region") : undefined}
          >
            <option value="" disabled>
              {t("regionPlaceholder")}
            </option>
            {regions.map(({ code }) => (
              <option key={code} value={code}>
                {tRegions(code)}
              </option>
            ))}
          </SelectField>
          <Field
            label={t("description")}
            hint={t("optional")}
            name="description"
            placeholder={t("descriptionPlaceholder")}
            autoComplete="off"
            maxLength={200}
            defaultValue={farm?.description ?? ""}
            error={fieldErrors.description && t("errors.description")}
          />
          <Field
            label={t("nationalId")}
            hint={t("nationalIdHint")}
            name="nationalId"
            placeholder={t("optional")}
            autoComplete="off"
            maxLength={40}
            defaultValue={farm?.nationalId ?? ""}
            error={fieldErrors.nationalId && t("errors.nationalId")}
          />

          <FormAlert code={isPending ? undefined : state.errorCode} />

          <Button type="submit" pending={isPending}>
            {t(isPending ? `${mode}.pending` : `${mode}.submit`)}
          </Button>
        </form>
        {farm && (
          <p className="mt-gap text-center">
            <Link
              href="/equipe"
              className="font-semibold text-lime underline-offset-4 hover:underline"
            >
              {t("cancel")}
            </Link>
          </p>
        )}
      </div>
    </PortalView>
  );
}
