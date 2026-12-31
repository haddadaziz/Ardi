"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

const knownCodes = [
  "INVALID_CREDENTIALS",
  "TOO_MANY_REQUESTS",
  "API_UNREACHABLE",
  "INVITEE_UNAVAILABLE",
  "INVITATION_NOT_FOUND",
  "TOO_MANY_INVITATIONS",
  "EMAIL_NOT_VERIFIED",
  "MAIL_UNAVAILABLE",
  "LINK_EXPIRED",
  "MEMBER_NOT_FOUND",
  "PARCEL_NOT_FOUND",
  "PARCEL_ARCHIVED",
  "CROP_IN_USE",
  "SEASON_OVERLAP",
  "SEASON_NOT_FOUND",
  "SOIL_ANALYSIS_EXISTS",
  "SOIL_ANALYSIS_NOT_FOUND",
  "BUILDING_NOT_FOUND",
  "BUILDING_IN_USE",
  "HERD_NOT_FOUND",
  "HERD_IN_USE",
  "NOT_ENOUGH_ANIMALS",
  "ANIMAL_NOT_FOUND",
  "ANIMAL_GONE",
  "PHOTO_UNREADABLE",
  "MOVEMENT_NOT_FOUND",
  "MOVEMENT_LOCKED",
  "GRAZING_NOT_FOUND",
  "ITEM_NOT_FOUND",
  "ITEM_ARCHIVED",
  "ITEM_IN_USE",
  "ITEM_NOT_SUITABLE",
  "NOT_ENOUGH_STOCK",
  "STOCK_MOVEMENT_NOT_FOUND",
  "STOCK_MOVEMENT_LOCKED",
  "TASK_NOT_FOUND",
  "TASK_CLOSED",
  "TASK_OPEN",
  "TASK_IN_USE",
  "DAR_ACTIVE",
  "HERD_HAS_TASKS",
  "ISSUE_NOT_FOUND",
  "HARVEST_NOT_FOUND",
  "LOT_IN_STOCK",
  "NO_CROP_ON_DAY",
  "WITHDRAWAL_ACTIVE",
  "NO_ANIMAL_ON_DAY",
  "ANIMAL_HAS_CARE",
  "DISEASE_NOT_FOUND",
  "HERD_LAYS_EGGS",
  "BREEDING_NOT_FOUND",
  "BREEDING_CLOSED",
  "BREEDING_HAS_BIRTHS",
  "BREEDING_REPLACED",
  "YOUNG_HAVE_RECORDS",
  "PRODUCTION_NOT_FOUND",
  "MILK_IN_OTHER_HERD",
  "WEIGHING_NOT_FOUND",
  "ANIMAL_HAS_RECORDS",
  "HERD_HAS_RECORDS",
  "ANIMAL_LOT_NOT_FOUND",
  "MILK_WITHHELD",
] as const;

/** The error of a whole form. Its place exists from the start, so that it is read aloud. */
export function FormAlert({ code }: { code?: string }) {
  const t = useTranslations("Errors");

  return (
    <div role="alert" className="empty:hidden">
      {code && (
        <AlertText>
          {t(knownCodes.find((known) => known === code) ?? "UNKNOWN")}
        </AlertText>
      )}
    </div>
  );
}

/** Comes into sight: on a phone, it can open under the bar of the pages. */
function AlertText({ children }: { children: string }) {
  const text = useRef<HTMLParagraphElement>(null);
  useEffect(() => text.current?.scrollIntoView({ block: "nearest" }), []);
  return (
    <p
      ref={text}
      className="animate-reveal rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-pretty text-alert"
    >
      {children}
    </p>
  );
}
