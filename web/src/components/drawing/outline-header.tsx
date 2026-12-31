"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { type Draft, MIN_CORNERS } from "@/components/map/draft";
import { closeStyle, Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import { findProblem, hectaresOf } from "@/lib/geometry";

type OutlineHeaderProps = {
  draft: Draft;
  title: string;
  exit: string;
  /** Something to check, which does not prevent saving. */
  warning?: string;
};

/** Above the form of a closed outline, whose corners can still move. */
export function OutlineHeader(props: OutlineHeaderProps) {
  const t = useTranslations("Draw");
  const { changeDraft } = useFarmMap();
  const { draft, warning } = props;
  const { target, corners, activeCorner } = draft;
  const problem = findProblem(corners, true);
  const message = problem ? t(problem) : warning;
  const canRemove = activeCorner !== null && corners.length > MIN_CORNERS;

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold tracking-tight rtl:tracking-normal">
          {props.title}
        </h2>
        <CancelLink href={props.exit} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <AreaCounter draft={draft} />
        {canRemove ? (
          <SmallButton
            onClick={() => changeDraft({ type: "remove", index: activeCorner })}
          >
            {t("removeCorner")}
          </SmallButton>
        ) : (
          <SmallButton onClick={() => changeDraft({ type: "start", target })}>
            {t("redraw")}
          </SmallButton>
        )}
      </div>
      <p
        role={message ? "alert" : undefined}
        className={`text-sm text-pretty ${message ? "text-alert" : "text-muted max-lg:hidden"}`}
      >
        {message ?? t("adjust")}
      </p>
    </>
  );
}

export function AreaCounter({ draft }: { draft: Draft }) {
  const t = useTranslations("Parcels");
  const format = useFormatter();
  const area = format.number(hectaresOf(draft.corners), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (
    <p className="text-4xl font-bold tracking-tight text-lime tabular-nums rtl:tracking-normal">
      {t("area", { area })}
    </p>
  );
}

function SmallButton(props: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      className="min-h-9 max-lg:min-h-11 cursor-pointer rounded-xl text-sm font-semibold text-lime underline-offset-4 hover:underline"
    >
      {props.children}
    </button>
  );
}

export function CancelLink({ href }: { href: string }) {
  const t = useTranslations("Draw");
  return (
    <Link
      href={href}
      aria-label={t("cancel")}
      title={t("cancel")}
      className={closeStyle}
    >
      <Icon path="M6 6l12 12M18 6L6 18" />
    </Link>
  );
}
