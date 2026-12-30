"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useState } from "react";
import { removeGrazing, removeMovement } from "@/app/livestock-actions";
import { useFarmMap } from "@/components/map/map-context";
import { RotationHeader } from "@/components/rotation/rotation-header";
import { buttonStyle } from "@/components/ui/button";
import type { Animal, HerdDetail, HerdMovement } from "@/lib/api";
import { Fact, linkStyle, Missing, Remove } from "./parts";
import { useShowDay } from "./use-show-day";

/** Above, law 49-99 asks for an authorization and a veterinarian. */
const MAX_FREE_POULTRY = 500;
/** Rows shown before the person asks for the others. */
const FIRST_ROWS = 6;

type Tab = "animals" | "movements" | "grazings";

export function HerdSheet({ herd }: { herd: HerdDetail | null }) {
  return herd ? <Sheet key={herd.id} herd={herd} /> : <Missing what="herd" />;
}

function Sheet({ herd }: { herd: HerdDetail }) {
  const t = useTranslations("Livestock");
  const showDay = useShowDay();
  const { buildings, parcels, user } = useFarmMap();
  const { id, name, species, breed, origin, headcount, tracking } = herd;
  const isIndividual = tracking === "INDIVIDUAL";
  const tabs: Tab[] = isIndividual
    ? ["animals", "movements", "grazings"]
    : ["movements", "grazings"];
  const [tab, setTab] = useState<Tab>(tabs[0]);
  const isManager = user.role === "MANAGER";
  const building = buildings.find(({ id }) => id === herd.buildingId);
  const pasture = parcels.find(({ id }) => id === herd.grazing?.parcelId);
  const page = `/elevage/troupeaux/${id}`;

  return (
    <article className="animate-rise space-y-3 px-5">
      <RotationHeader
        title={name}
        subtitle={[t(`species.${species}`), breed].filter(Boolean).join(" · ")}
        exit={building ? `/elevage/batiments/${building.id}` : "/elevage"}
        exitLabel={t("back")}
      />
      <div className="flex items-baseline justify-between gap-3">
        <p
          aria-live="polite"
          className="text-4xl font-bold tracking-tight text-lime tabular-nums rtl:tracking-normal"
        >
          {t("animals", { count: headcount })}
        </p>
        {isManager && (
          <Link
            href={`${page}/modifier`}
            className={`${linkStyle} font-semibold`}
          >
            {t("edit")}
          </Link>
        )}
      </div>
      {species === "POULTRY" && headcount > MAX_FREE_POULTRY && (
        <p className="rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-sm text-pretty text-alert">
          {t("law", { max: MAX_FREE_POULTRY })}
        </p>
      )}
      <dl className="divide-y divide-line border-y border-line">
        {building && (
          <Fact label={t("building")}>
            <Link
              href={`/elevage/batiments/${building.id}`}
              className={linkStyle}
            >
              {building.name}
            </Link>
          </Fact>
        )}
        <Fact label={t("pasture")}>
          <Link href={`${page}/paturage`} className={linkStyle}>
            {pasture?.name ?? t("lead")}
          </Link>
        </Fact>
        {/* The animals followed one by one each have their own arrival. */}
        {!isIndividual && herd.arrivalDate && (
          <Fact label={t("arrival")}>{showDay(herd.arrivalDate)}</Fact>
        )}
        {origin && <Fact label={t("origin")}>{origin}</Fact>}
      </dl>
      <div
        role="group"
        aria-label={t("views")}
        className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-surface p-1"
      >
        {tabs.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === tab}
            onClick={() => setTab(value)}
            className="min-h-10 cursor-pointer rounded-xl text-sm font-semibold text-muted transition-colors duration-200 hover:text-ink aria-pressed:bg-ground aria-pressed:text-ink"
          >
            {t(`tabs.${value}`)}
          </button>
        ))}
      </div>
      {tab === "animals" && <Animals herd={herd} />}
      {tab === "movements" && (
        <Movements herdId={id} movements={herd.movements} canUndo={isManager} />
      )}
      {tab === "grazings" && <Grazings herd={herd} canRemove={isManager} />}
      <div className={isIndividual ? "grid grid-cols-[2fr_3fr] gap-3" : ""}>
        {(!isIndividual || headcount > 0) && (
          <Link
            href={`${page}/mouvement`}
            className={buttonStyle(isIndividual ? "outline" : "primary")}
          >
            {t(isIndividual ? "leave" : "addMovement")}
          </Link>
        )}
        {isIndividual && (
          <Link
            href={`${page}/animaux/ajouter`}
            className={`${buttonStyle("primary")} ${headcount > 0 ? "" : "col-span-2"}`}
          >
            {t(isManager ? "addAnimal" : "addBirth")}
          </Link>
        )}
      </div>
    </article>
  );
}

function Animals({ herd }: { herd: HerdDetail }) {
  const t = useTranslations("Livestock");
  const [text, setText] = useState("");
  const search = text.trim().toLocaleLowerCase();
  const matches = ({ tagNumber, name }: Animal) =>
    `${tagNumber} ${name ?? ""}`.toLocaleLowerCase().includes(search);
  // Those that left come last, and only leave a trace.
  const animals = herd.animals
    .filter(matches)
    .sort(
      (a, b) => Number(b.status === "ACTIVE") - Number(a.status === "ACTIVE"),
    );

  if (herd.animals.length === 0) {
    return <p className="text-pretty text-muted">{t("noAnimal")}</p>;
  }
  return (
    <div className="space-y-2">
      {herd.animals.length > FIRST_ROWS && (
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={t("search")}
          placeholder={t("search")}
          className="h-control w-full rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 outline-none placeholder:text-muted hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20"
        />
      )}
      {animals.length === 0 && <p className="text-muted">{t("noMatch")}</p>}
      <Rows
        key={search}
        rows={animals.map(({ id, tagNumber, name, sex, status }) => (
          <li key={id}>
            <Link
              href={`/elevage/troupeaux/${herd.id}/animaux/${id}`}
              className={`-mx-3 flex items-center justify-between gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface ${status === "ACTIVE" ? "" : "text-muted"}`}
            >
              <span className="min-w-0 truncate">
                <strong className="font-semibold">{tagNumber}</strong>
                {name && <span className="text-muted"> · {name}</span>}
              </span>
              <span className="shrink-0 text-sm text-muted">
                {status === "ACTIVE"
                  ? t(`sexes.${sex}`)
                  : t(`statuses.${status}`)}
              </span>
            </Link>
          </li>
        ))}
      />
    </div>
  );
}

const isArrival = ({ type }: HerdMovement) =>
  ["INITIAL", "BIRTH", "PURCHASE", "TRANSFER_IN"].includes(type);

type MovementsProps = {
  herdId: string;
  movements: HerdMovement[];
  canUndo: boolean;
};

export function Movements({ herdId, movements, canUndo }: MovementsProps) {
  const t = useTranslations("Livestock");
  const format = useFormatter();
  const showDay = useShowDay();
  if (movements.length === 0) {
    return <p className="text-pretty text-muted">{t("noMovement")}</p>;
  }
  return (
    <Rows
      rows={movements.map((movement) => {
        const { id, type, date, quantity, notes } = movement;
        const { animalId, animalTag, otherHerd } = movement;
        const isIn = isArrival(movement);
        // The arrival of an animal goes away with the animal itself.
        const canRemove =
          canUndo && (!animalId || !isIn || type === "TRANSFER_IN");
        return (
          <li
            key={id}
            className="flex flex-wrap items-center justify-between gap-x-3 py-1.5"
          >
            <div className="min-w-0 grow basis-0">
              <p className="font-semibold">
                {t(`movements.${type}`)}
                {otherHerd && ` · ${otherHerd}`}
              </p>
              <p className="text-sm text-pretty text-muted">
                {[showDay(date), animalTag, notes].filter(Boolean).join(" · ")}
              </p>
            </div>
            <span
              className={`font-semibold tabular-nums ${isIn ? "text-lime" : ""}`}
            >
              {isIn ? "+" : "−"}
              {format.number(quantity)}
            </span>
            {canRemove && (
              <Remove
                isSmall
                label={t("undo")}
                question={t("undoQuestion")}
                action={() => removeMovement(herdId, id)}
              />
            )}
          </li>
        );
      })}
    />
  );
}

function Grazings({
  herd,
  canRemove,
}: {
  herd: HerdDetail;
  canRemove: boolean;
}) {
  const t = useTranslations("Livestock");
  const showDay = useShowDay();
  const { parcels } = useFarmMap();
  if (herd.grazings.length === 0) {
    return <p className="text-pretty text-muted">{t("noGrazing")}</p>;
  }
  return (
    <Rows
      rows={herd.grazings.map(({ id, parcelId, startDate, endDate }) => (
        <li
          key={id}
          className="flex flex-wrap items-center justify-between gap-x-3 py-1.5"
        >
          <div className="min-w-0 grow basis-0">
            <p className="truncate font-semibold">
              {parcels.find(({ id }) => id === parcelId)?.name}
            </p>
            <p className="text-sm text-muted">
              {endDate
                ? t("dates", {
                    from: showDay(startDate),
                    to: showDay(endDate),
                  })
                : t("since", { date: showDay(startDate) })}
            </p>
          </div>
          {canRemove && (
            <Remove
              isSmall
              label={t("undo")}
              question={t("undoGrazing")}
              action={() => removeGrazing(herd.id, id)}
            />
          )}
        </li>
      ))}
    />
  );
}

/** A long list stays short until the person asks for the rest. */
function Rows({ rows }: { rows: ReactNode[] }) {
  const t = useTranslations("Livestock");
  const [isOpen, setIsOpen] = useState(false);
  const hidden = isOpen ? 0 : Math.max(0, rows.length - FIRST_ROWS);
  return (
    <div>
      <ul className="divide-y divide-line">
        {hidden > 0 ? rows.slice(0, FIRST_ROWS) : rows}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="min-h-11 w-full cursor-pointer text-sm font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("showAll", { count: hidden })}
        </button>
      )}
    </div>
  );
}
