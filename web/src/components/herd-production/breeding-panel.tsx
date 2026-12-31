"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import {
  failBreeding,
  removeBreeding,
  reopenBreeding,
} from "@/app/herd-production-actions";
import { linkStyle, Missing, Remove, Rows } from "@/components/livestock/parts";
import { useShowDay } from "@/components/livestock/use-show-day";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import type { Animal, Breeding } from "@/lib/api";
import { daysBetween } from "@/lib/days";

type BreedingPanelProps = {
  herdId: string;
  breedings: Breeding[] | null;
  /** Shows the breedings of this mother only. */
  animal?: Pick<Animal, "id" | "tagNumber" | "status">;
  today: string;
};

/** The births that are expected, then what happened to the breedings before. */
export function BreedingPanel(props: BreedingPanelProps) {
  const { herdId, animal, today } = props;
  const t = useTranslations("Breeding");
  const { herds } = useFarmMap();
  const herd = herds.find(({ id }) => id === herdId);
  if (!herd || !props.breedings || herd.species === "POULTRY")
    return <Missing what="herd" />;
  const breedings = props.breedings.filter(
    ({ animalId }) => !animal || animalId === animal.id,
  );
  const expected = breedings
    .filter(({ status }) => status === "EXPECTED")
    .toSorted((a, b) => a.expectedOn.localeCompare(b.expectedOn));
  const past = breedings.filter(({ status }) => status !== "EXPECTED");
  const page = `/elevage/troupeaux/${herdId}`;
  const canAdd = herd.headcount > 0 && (!animal || animal.status === "ACTIVE");

  return (
    <article className="animate-rise space-y-4 px-5">
      <RotationHeader
        title={t("title")}
        subtitle={[animal?.tagNumber, herd.name].filter(Boolean).join(" · ")}
        exit={animal ? `${page}/animaux/${animal.id}` : page}
        exitLabel={t("back")}
      />
      {breedings.length === 0 && (
        <p className="text-pretty text-muted">{t("empty")}</p>
      )}
      {expected.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">{t("expected")}</h2>
          <ul className="divide-y divide-line">
            {expected.map((breeding) => (
              <Expected key={breeding.id} breeding={breeding} today={today} />
            ))}
          </ul>
        </section>
      )}
      {canAdd && (
        <Link
          href={`${page}/reproduction/ajouter${animal ? `?animal=${animal.id}` : ""}`}
          className={buttonStyle("primary")}
        >
          {t("add")}
        </Link>
      )}
      {past.length > 0 && (
        <section>
          <h2 className="text-sm text-muted">{t("past")}</h2>
          <Rows
            rows={past.map((breeding) => (
              <Past key={breeding.id} breeding={breeding} />
            ))}
          />
        </section>
      )}
    </article>
  );
}

/** Who was bred: a mother by her tag, or some females of a batch. */
export function useMotherName() {
  const t = useTranslations("Breeding");
  return ({ animalTag, animalName, females }: Breeding) =>
    animalTag
      ? [animalTag, animalName].filter(Boolean).join(" · ")
      : t("females", { count: females });
}

/** How long before the birth, or how late it is. */
export function ExpectedDay(props: { breeding: Breeding; today: string }) {
  const { breeding, today } = props;
  const t = useTranslations("Breeding");
  const showDay = useShowDay();
  const days = daysBetween(today, breeding.expectedOn);
  return (
    <span className="shrink-0 text-end text-sm">
      <span
        className={`block font-semibold tabular-nums ${days < 0 ? "text-alert" : days <= 14 ? "text-lime" : ""}`}
      >
        {days < 0 ? t("late", { count: -days }) : t("in", { count: days })}
      </span>
      <span className="block text-muted">{showDay(breeding.expectedOn)}</span>
    </span>
  );
}

function useDetails() {
  const t = useTranslations("Breeding");
  const showDay = useShowDay();
  return ({ type, date, sire, notes }: Breeding) =>
    [t(`types.${type}`, { day: showDay(date) }), sire, notes]
      .filter(Boolean)
      .join(" · ");
}

function Expected(props: { breeding: Breeding; today: string }) {
  const { breeding, today } = props;
  const t = useTranslations("Breeding");
  const { user } = useFarmMap();
  const nameOf = useMotherName();
  const detailsOf = useDetails();
  const { id, herdId, animalId, date, born } = breeding;
  // Nothing can follow a breeding on its own day.
  const canEnd = date < today;
  return (
    <li className="py-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold wrap-anywhere">
            {animalId ? (
              <Link
                href={`/elevage/troupeaux/${herdId}/animaux/${animalId}`}
                className="py-2.5 underline-offset-4 hover:underline"
              >
                {nameOf(breeding)}
              </Link>
            ) : (
              nameOf(breeding)
            )}
          </p>
          <p className="text-sm text-pretty wrap-anywhere text-muted">
            {detailsOf(breeding)}
          </p>
          {born > 0 && (
            <p className="text-sm text-lime">{t("born", { count: born })}</p>
          )}
        </div>
        <ExpectedDay breeding={breeding} today={today} />
      </div>
      <div className="flex flex-wrap items-center gap-x-5">
        {canEnd && (
          <Link
            href={`/elevage/troupeaux/${herdId}/reproduction/${id}/mise-bas`}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-lime underline-offset-4 hover:underline"
          >
            {t("recordBirth")}
          </Link>
        )}
        {canEnd && born === 0 && (
          <Remove
            isSmall
            label={t("fail")}
            question={t("failQuestion")}
            hint={t("failHint")}
            action={() => failBreeding(herdId, id)}
          />
        )}
        {user.role === "MANAGER" && born === 0 && (
          <Remove
            isSmall
            label={t("remove")}
            question={t("removeQuestion")}
            action={() => removeBreeding(herdId, id)}
          />
        )}
      </div>
    </li>
  );
}

function Past({ breeding }: { breeding: Breeding }) {
  const t = useTranslations("Breeding");
  const showDay = useShowDay();
  const { user } = useFarmMap();
  const nameOf = useMotherName();
  const detailsOf = useDetails();
  const { id, herdId, status, closedOn, born, young } = breeding;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 py-2">
      <div className="min-w-0 grow basis-0">
        <p className="font-semibold wrap-anywhere">{nameOf(breeding)}</p>
        <p className="text-sm text-pretty wrap-anywhere text-muted">
          {detailsOf(breeding)}
        </p>
        <p
          className={`text-sm ${status === "BIRTH" ? "text-lime" : "text-muted"}`}
        >
          {[
            status === "BIRTH" ? t("born", { count: born }) : t(status === "GONE" ? "gone" : "failed"),
            closedOn && showDay(closedOn),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {young.length > 0 && (
          <p className="flex flex-wrap gap-x-4 text-sm">
            {young.map((animal) => (
              <Link
                key={animal.id}
                href={`/elevage/troupeaux/${animal.herdId}/animaux/${animal.id}`}
                className={linkStyle}
              >
                {animal.tagNumber}
              </Link>
            ))}
          </p>
        )}
      </div>
      {user.role === "MANAGER" && status !== "GONE" && (
        <Remove
          isSmall
          label={t("undo")}
          question={t("undoQuestion")}
          hint={status === "BIRTH" ? t("undoHint") : undefined}
          action={() => reopenBreeding(herdId, id)}
        />
      )}
    </li>
  );
}
