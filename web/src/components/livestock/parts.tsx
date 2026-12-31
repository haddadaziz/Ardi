"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import {
  type CSSProperties,
  type ReactNode,
  useState,
  useTransition,
} from "react";
import { useFarmMap } from "@/components/map/map-context";
import { HealthLine } from "@/components/animal-health/parts";
import { PageHeading } from "@/components/page-heading";
import { Button, buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import type { Building, Herd } from "@/lib/api";

export const linkStyle =
  "-my-2.5 inline-flex min-h-11 items-center text-lime underline-offset-4 hover:underline";

export function Missing(props: {
  what: "building" | "herd" | "animal" | "breeding" | "movement";
}) {
  const { what } = props;
  const t = useTranslations("Livestock");
  return (
    <div className="animate-rise space-y-4 px-5">
      <PageHeading title={t(`missing.${what}`)} subtitle={t("missing.hint")} />
      <Link href="/elevage" className={buttonStyle("outline")}>
        {t("back")}
      </Link>
    </div>
  );
}

export function Fact({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-end font-semibold">{children}</dd>
    </div>
  );
}

/** How full a building is. The numbers are always written beside it. */
export function OccupancyBar({ headcount, capacity }: Building) {
  return (
    <div
      aria-hidden="true"
      data-full={headcount > capacity}
      className="occupancy"
      style={{ "--ratio": headcount / capacity } as CSSProperties}
    >
      <span />
    </div>
  );
}

export function HerdRow({ herd }: { herd: Herd }) {
  const t = useTranslations("Livestock");
  const format = useFormatter();
  const { parcels, health } = useFarmMap();
  const own = health.find(({ herdId }) => herdId === herd.id);
  const { id, name, species, breed, headcount, grazing } = herd;
  const pasture = parcels.find(({ id }) => id === grazing?.parcelId);
  return (
    <Link
      href={`/elevage/troupeaux/${id}`}
      className="flex items-center gap-3 rounded-2xl px-3 py-2 transition-colors duration-200 hover:bg-surface"
    >
      <span className="min-w-0 grow">
        <span className="block truncate font-semibold">{name}</span>
        <span className="block truncate text-sm text-muted">
          {[
            t(`species.${species}`),
            breed,
            pasture && t("grazingOn", { parcel: pasture.name }),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        {own && <HealthLine health={own} />}
      </span>
      <span className="shrink-0 font-semibold tabular-nums">
        {format.number(headcount)}
      </span>
    </Link>
  );
}

type RemoveProps = {
  label: string;
  /** The two answers, when "remove" and "keep" do not suit the question. */
  confirm?: string;
  keep?: string;
  question: string;
  hint?: string;
  /** Returns the code of the error, if there is one. */
  action: () => Promise<string | undefined>;
  /** A small link in a list, instead of a button. */
  isSmall?: boolean;
};

/** Asks once more before something disappears. */
export function Remove(props: RemoveProps) {
  const t = useTranslations("Livestock");
  const { label, question, hint, action, isSmall } = props;
  const { confirm = label, keep = t("keep") } = props;
  const [isAsking, setIsAsking] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();

  if (!isAsking) {
    return isSmall ? (
      <button
        type="button"
        onClick={() => setIsAsking(true)}
        className="min-h-9 max-lg:min-h-11 cursor-pointer text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline"
      >
        {label}
      </button>
    ) : (
      <Button variant="outline" onClick={() => setIsAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div
      role="group"
      aria-label={question}
      className="w-full animate-reveal space-y-3"
    >
      <div>
        <p className="font-semibold">{question}</p>
        {hint && <p className="text-sm text-pretty text-muted">{hint}</p>}
      </div>
      <FormAlert code={errorCode} />
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" autoFocus onClick={() => setIsAsking(false)}>
          {keep}
        </Button>
        <Button
          pending={isPending}
          onClick={() =>
            startTransition(async () => setErrorCode(await action()))
          }
        >
          {confirm}
        </Button>
      </div>
    </div>
  );
}

/** Rows shown before the person asks for the others. */
export const FIRST_ROWS = 6;

/** A long list stays short until the person asks for the rest. */
export function Rows({ rows }: { rows: ReactNode[] }) {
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
