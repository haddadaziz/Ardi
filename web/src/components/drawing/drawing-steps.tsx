"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { type Draft, MIN_CORNERS } from "@/components/map/draft";
import { useFarmMap } from "@/components/map/map-context";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";
import { findProblem } from "@/lib/geometry";
import { AreaCounter, CancelLink } from "./outline-header";
import { PlaceSearch } from "./place-search";

type DrawingStepsProps = {
  draft: Draft;
  title: string;
  /** What to do first. */
  start: string;
  exit: string;
  /** Helps to find the place on the map before the first corner. */
  hasSearch: boolean;
  /** Another way to start. */
  children?: ReactNode;
};

/** An outline that is still open: finding the place, then touching each corner. */
export function DrawingSteps(props: DrawingStepsProps) {
  const t = useTranslations("Draw");
  const { changeDraft } = useFarmMap();
  const { corners } = props.draft;
  const isEmpty = corners.length === 0;
  const problem = findProblem(corners, false);
  const missing = MIN_CORNERS - corners.length;
  const help = isEmpty
    ? props.start
    : missing > 0
      ? t("more", { count: missing })
      : t("ready");

  return (
    <div className="animate-rise space-y-4 px-5">
      <div className="flex items-start justify-between gap-3">
        <PageHeading title={props.title} subtitle={help} />
        <CancelLink href={props.exit} />
      </div>
      {isEmpty ? (
        props.hasSearch && <PlaceSearch />
      ) : (
        <AreaCounter draft={props.draft} />
      )}
      {isEmpty && props.children}
      {problem && (
        <p role="alert" className="animate-reveal text-alert">
          {t(problem)}
        </p>
      )}
      <CornerHere />
      {!isEmpty && (
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="outline"
            onClick={() =>
              changeDraft({ type: "remove", index: corners.length - 1 })
            }
          >
            {t("undo")}
          </Button>
          <Button
            onClick={() => changeDraft({ type: "close" })}
            disabled={missing > 0 || problem !== null}
            className="disabled:cursor-default disabled:opacity-40"
          >
            {t("finish")}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Beyond, the position could be in the field of a neighbour. In metres. */
const MAX_ACCURACY = 25;

/** For someone who walks around the field: a corner where they stand. */
function CornerHere() {
  const t = useTranslations("Draw");
  const { here, changeDraft } = useFarmMap();
  if (!here) return null;
  const isPrecise = here.accuracy <= MAX_ACCURACY;
  return (
    <div className="animate-reveal">
      <Button
        variant="outline"
        onClick={() => changeDraft({ type: "add", position: here.at })}
        disabled={!isPrecise}
        className="disabled:cursor-default disabled:opacity-40"
      >
        <span aria-hidden="true" className="here-dot" />
        {t("cornerHere")}
      </Button>
      <p className="mt-1.5 text-center text-sm text-pretty text-muted">
        {t(isPrecise ? "accuracy" : "notPrecise", {
          metres: Math.round(here.accuracy),
        })}
      </p>
    </div>
  );
}
