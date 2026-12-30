"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import { removeIssue, saveIssue } from "@/app/issue-actions";
import { Remove } from "@/components/livestock/parts";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field, SelectField } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { CropIssue } from "@/lib/api";

type IssueFormProps = { parcelId: string; issue?: CropIssue; today: string };

/** Reports a disease or a pest, or corrects what was reported. */
export function IssueForm({ parcelId, issue, today }: IssueFormProps) {
  const t = useTranslations("IssueForm");
  const tHealth = useTranslations("Health");
  const { parcels, user } = useFarmMap();
  const { state, isPending, fieldErrors, formProps } = useForm(saveIssue);
  const [kind, setKind] = useState<CropIssue["kind"]>(issue?.kind ?? "DISEASE");
  const names = useId();
  const parcel = parcels.find(
    ({ id, isArchived }) => id === parcelId && !isArchived,
  );
  if (!parcel) return <MissingParcel />;

  return (
    <div className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t(issue ? "editTitle" : "title")}
        subtitle={parcel.name}
        exit={`/parcelles/${parcelId}/sante`}
        exitLabel={t("cancel")}
      />
      <form {...formProps} className="space-y-3">
        <input type="hidden" name="parcelId" value={parcelId} />
        {issue && <input type="hidden" name="id" value={issue.id} />}
        <div
          onChange={({ target }) => {
            const { name, value } = target as HTMLInputElement;
            if (name === "kind") setKind(value as CropIssue["kind"]);
          }}
        >
          <ChoiceField
            label={t("kind")}
            name="kind"
            options={(["DISEASE", "PEST"] as const).map(
              (kind) => [kind, tHealth(`kinds.${kind}`)] as const,
            )}
            defaultValue={kind}
          />
        </div>
        <div className="grid grid-cols-[3fr_2fr] gap-3">
          <Field
            label={t("name")}
            name="name"
            list={names}
            placeholder={t("namePlaceholder")}
            autoComplete="off"
            required
            minLength={2}
            maxLength={60}
            defaultValue={issue?.name}
            error={fieldErrors.name && t("errors.name")}
          />
          {/* Only suggestions: any other name is accepted. */}
          <datalist id={names}>
            {t(`known.${kind}`)
              .split(", ")
              .map((name) => (
                <option key={name} value={name} />
              ))}
          </datalist>
          <SelectField
            isNarrow
            label={t("severity")}
            name="severity"
            defaultValue={issue?.severity ?? "MEDIUM"}
          >
            {(["LOW", "MEDIUM", "HIGH"] as const).map((severity) => (
              <option key={severity} value={severity}>
                {tHealth(`severities.${severity}`)}
              </option>
            ))}
          </SelectField>
        </div>
        <div className={issue ? "grid grid-cols-2 gap-3" : ""}>
          <Field
            label={t("observedOn")}
            name="observedOn"
            type="date"
            required
            min="1950-01-01"
            max={today}
            defaultValue={issue?.observedOn ?? today}
            error={fieldErrors.observedOn && t("errors.date")}
          />
          {issue && (
            <Field
              label={t("resolvedOn")}
              name="resolvedOn"
              type="date"
              min="1950-01-01"
              max={today}
              defaultValue={issue.resolvedOn ?? undefined}
              error={fieldErrors.resolvedOn && t("errors.resolvedOn")}
            />
          )}
        </div>
        <Field
          label={t("notes")}
          name="notes"
          autoComplete="off"
          maxLength={300}
          placeholder={t("optional")}
          defaultValue={issue?.notes ?? undefined}
        />
        <FormAlert code={isPending ? undefined : state.errorCode} />
        <Button type="submit" pending={isPending}>
          {t(isPending ? "saving" : issue ? "save" : "create")}
        </Button>
      </form>
      {issue && user.role === "MANAGER" && (
        <Remove
          isSmall
          label={t("remove")}
          question={t("removeQuestion")}
          hint={t("removeHint")}
          action={() => removeIssue(parcelId, issue.id)}
        />
      )}
    </div>
  );
}
