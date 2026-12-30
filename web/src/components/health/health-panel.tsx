"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { resolveIssue } from "@/app/issue-actions";
import { Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { MissingParcel } from "@/components/parcels/parcel-sheet";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { CropIssue, Parcel } from "@/lib/api";

const actionStyle =
  "inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-lime underline-offset-4 hover:underline aria-disabled:opacity-50";

type HealthPanelProps = { id: string; issues: CropIssue[] };

/** The diseases and the pests of a parcel: those that last, then the others. */
export function HealthPanel({ id, issues }: HealthPanelProps) {
  const t = useTranslations("Health");
  const { parcels } = useFarmMap();
  const parcel = parcels.find((parcel) => parcel.id === id);
  if (!parcel) return <MissingParcel />;

  const current = issues.filter(({ resolvedOn }) => !resolvedOn);
  const past = issues.filter(({ resolvedOn }) => resolvedOn);
  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={parcel.name}
        exit={`/parcelles/${id}`}
        exitLabel={t("back")}
      />
      {current.length === 0 && (
        <p
          data-soil="GOOD"
          className="flex items-center gap-2 text-lg font-semibold text-(--soil)"
        >
          <span
            aria-hidden="true"
            className="size-2.5 rounded-full bg-(--soil)"
          />
          {t("levels.GOOD")}
        </p>
      )}
      {issues.length === 0 && (
        <p className="text-pretty text-muted">{t("empty")}</p>
      )}
      {current.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">{t("current")}</h2>
          <ul className="divide-y divide-line">
            {current.map((issue) => (
              <Current key={issue.id} issue={issue} parcel={parcel} />
            ))}
          </ul>
        </section>
      )}
      {!parcel.isArchived && (
        <Link
          href={`/parcelles/${id}/sante/signaler`}
          className={buttonStyle(current.length > 0 ? "outline" : "primary")}
        >
          {t("report")}
        </Link>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">{t("past")}</h2>
          <Rows
            rows={past.map((issue) => (
              <Past key={issue.id} issue={issue} parcel={parcel} />
            ))}
          />
        </section>
      )}
    </article>
  );
}

type IssueProps = { issue: CropIssue; parcel: Parcel };

function Current({ issue, parcel }: IssueProps) {
  const t = useTranslations("Health");
  const showDay = useShowDay();
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();
  const { id, kind, name, severity, observedOn, notes, reportedBy } = issue;
  const treatment = new URLSearchParams({
    parcelle: parcel.id,
    type: "PHYTO_TREATMENT",
    titre: t("treatTitle", { name }),
  });
  return (
    <li className="py-2.5">
      <p
        data-soil={severity === "HIGH" ? "POOR" : "WATCH"}
        className="flex items-center gap-2 text-lg font-semibold wrap-anywhere"
      >
        <span
          aria-hidden="true"
          className="size-2.5 shrink-0 rounded-full bg-(--soil)"
        />
        {name}
      </p>
      <p className="text-sm text-pretty wrap-anywhere text-muted">
        {[
          `${t(`kinds.${kind}`)}, ${t("severityOf", { severity })}`,
          t("seen", { date: showDay(observedOn) }),
          reportedBy,
          notes,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <FormAlert code={errorCode} />
      {!parcel.isArchived && (
        <div className="flex flex-wrap gap-x-5">
          <Link
            href={`/interventions/nouvelle?${treatment}`}
            className={actionStyle}
          >
            {t("treat")}
          </Link>
          <button
            type="button"
            aria-disabled={isPending}
            onClick={() => {
              if (isPending) return;
              startTransition(async () =>
                setErrorCode(await resolveIssue(parcel.id, issue)),
              );
            }}
            className={actionStyle}
          >
            {t("resolve")}
          </button>
          <Link
            href={`/parcelles/${parcel.id}/sante/${id}`}
            className={`${actionStyle} text-muted!`}
          >
            {t("correct")}
          </Link>
        </div>
      )}
    </li>
  );
}

function Past({ issue, parcel }: IssueProps) {
  const t = useTranslations("Health");
  const showDay = useShowDay();
  const { id, name, kind, observedOn, resolvedOn } = issue;
  return (
    <li className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">{name}</p>
        <p className="text-sm text-muted">
          {t(`kinds.${kind}`)}
          {" · "}
          {t("dates", {
            from: showDay(observedOn),
            to: showDay(resolvedOn!),
          })}
        </p>
      </div>
      {!parcel.isArchived && (
        <Link
          href={`/parcelles/${parcel.id}/sante/${id}`}
          className={`${actionStyle} text-muted!`}
        >
          {t("correct")}
        </Link>
      )}
    </li>
  );
}
