"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { resolveDisease } from "@/app/animal-health-actions";
import { Missing, Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { TaskRow } from "@/components/tasks/parts";
import { buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { AnimalDisease, Herd, HerdHealthDetail, Task } from "@/lib/api";
import { dayOf, isOpen } from "@/lib/tasks";
import {
  alertStyle,
  AnimalWithdrawals,
  CareLink,
  HealthNotices,
} from "./parts";

const actionStyle =
  "inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-lime underline-offset-4 hover:underline aria-disabled:opacity-50";

type HerdHealthPanelProps = {
  herdId: string;
  health: HerdHealthDetail | null;
  cares: Task[];
  /** Shows the health record of this animal only. */
  animal?: { id: string; tagNumber: string };
};

/** The health record of a herd, or of one of its animals. */
export function HerdHealthPanel(props: HerdHealthPanelProps) {
  const { herdId, health, animal } = props;
  const t = useTranslations("AnimalHealth");
  const { herds } = useFarmMap();
  const herd = herds.find(({ id }) => id === herdId);
  if (!herd || !health) return <Missing what="herd" />;

  // Without animals, a care or a disease concerns the whole herd.
  const cares = props.cares.filter(
    ({ animals }) =>
      !animal ||
      animals.length === 0 ||
      animals.some(({ id }) => id === animal.id),
  );
  const diseases = health.diseases.filter(
    ({ animalId }) => !animal || !animalId || animalId === animal.id,
  );
  const current = diseases.filter(({ resolvedOn }) => !resolvedOn);
  const past = diseases.filter(({ resolvedOn }) => resolvedOn);
  const planned = cares
    .filter(isOpen)
    .toSorted((a, b) => dayOf(a).localeCompare(dayOf(b)));
  const done = cares.filter((care) => care.status === "COMPLETED");
  const broken = health.brokenExits.filter(
    ({ animalTag }) => !animal || animalTag === animal.tagNumber,
  );
  const page = `/elevage/troupeaux/${herdId}`;
  const target = new URLSearchParams({
    troupeau: herdId,
    ...(animal && { animal: animal.id }),
  });

  return (
    <article className="animate-rise space-y-4">
      <div className="space-y-3 px-5">
        <RotationHeader
          title={t("title")}
          subtitle={[animal?.tagNumber, herd.name].filter(Boolean).join(" · ")}
          exit={animal ? `${page}/animaux/${animal.id}` : page}
          exitLabel={t("back")}
        />
        {animal ? (
          <AnimalWithdrawals herdId={herdId} animalId={animal.id} />
        ) : (
          <HealthNotices health={health} />
        )}
        {broken.map((exit) => (
          <BrokenExit key={exit.id} exit={exit} />
        ))}
        <div className="grid grid-cols-2 gap-3">
          <Link
            href={`${page}/sante/signaler${animal ? `?animal=${animal.id}` : ""}`}
            className={buttonStyle("outline")}
          >
            {t("report")}
          </Link>
          <Link
            href={`/interventions/nouvelle?${target}&type=VET_TREATMENT`}
            className={buttonStyle("primary")}
          >
            {t("addCare")}
          </Link>
        </div>
        {current.length > 0 && (
          <section>
            <h2 className="text-sm text-muted">{t("sick")}</h2>
            <ul className="divide-y divide-line">
              {current.map((disease) => (
                <Current key={disease.id} disease={disease} herd={herd} />
              ))}
            </ul>
          </section>
        )}
        {cares.length + diseases.length === 0 && (
          <p className="text-pretty text-muted">{t("empty")}</p>
        )}
      </div>
      <Cares title={t("planned")} cares={planned} />
      <Cares title={t("done")} cares={done} />
      {past.length > 0 && (
        <section className="px-5">
          <h2 className="text-sm text-muted">{t("past")}</h2>
          <Rows
            rows={past.map((disease) => (
              <Past key={disease.id} disease={disease} herdId={herdId} />
            ))}
          />
        </section>
      )}
    </article>
  );
}

function Cares({ title, cares }: { title: string; cares: Task[] }) {
  if (cares.length === 0) return null;
  return (
    <section>
      <h2 className="px-5 text-sm text-muted">{title}</h2>
      <div className="px-2">
        <Rows
          rows={cares.map((care) => (
            <li key={care.id}>
              <TaskRow task={care} />
            </li>
          ))}
        />
      </div>
    </section>
  );
}

function BrokenExit({
  exit,
}: {
  exit: HerdHealthDetail["brokenExits"][number];
}) {
  const t = useTranslations("AnimalHealth");
  const tLivestock = useTranslations("Livestock");
  const showDay = useShowDay();
  const { type, date, quantity, animalTag, endDate, care } = exit;
  return (
    <div className={alertStyle}>
      <p>
        {t("brokenExit", {
          movement: tLivestock(`movements.${type}`),
          who: animalTag ?? tLivestock("animals", { count: quantity }),
          day: showDay(date),
          endDate: showDay(endDate),
        })}
      </p>
      <CareLink care={care} />
    </div>
  );
}

function Current({ disease, herd }: { disease: AnimalDisease; herd: Herd }) {
  const t = useTranslations("AnimalHealth");
  const showDay = useShowDay();
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();
  const { id, name, severity, observedOn, notes, reportedBy } = disease;
  const { animalId, animalTag } = disease;
  const treatment = new URLSearchParams({
    troupeau: herd.id,
    type: "VET_TREATMENT",
    titre: t("treatTitle", { name }),
    ...(animalId && { animal: animalId }),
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
          animalTag ?? t("wholeHerd"),
          t("severityOf", { severity }),
          t("seen", { date: showDay(observedOn) }),
          reportedBy,
          notes,
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <FormAlert code={errorCode} />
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
              setErrorCode(await resolveDisease(herd.id, disease)),
            );
          }}
          className={actionStyle}
        >
          {t("resolve")}
        </button>
        <Link
          href={`/elevage/troupeaux/${herd.id}/sante/${id}`}
          className={`${actionStyle} text-muted!`}
        >
          {t("correct")}
        </Link>
      </div>
    </li>
  );
}

function Past(props: { disease: AnimalDisease; herdId: string }) {
  const { disease, herdId } = props;
  const t = useTranslations("AnimalHealth");
  const showDay = useShowDay();
  const { id, name, animalTag, observedOn, resolvedOn } = disease;
  return (
    <li className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">{name}</p>
        <p className="text-sm text-muted">
          {animalTag ?? t("wholeHerd")}
          {" · "}
          {t("dates", {
            from: showDay(observedOn),
            to: showDay(resolvedOn!),
          })}
        </p>
      </div>
      <Link
        href={`/elevage/troupeaux/${herdId}/sante/${id}`}
        className={`${actionStyle} text-muted!`}
      >
        {t("correct")}
      </Link>
    </li>
  );
}
