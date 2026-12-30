"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { useFarmMap } from "@/components/map/map-context";
import { useCropName } from "@/components/parcels/use-crop-name";
import type { Parcel, Season } from "@/lib/api";
import { daysBetween } from "@/lib/days";

const tones: Record<string, string> = {
  Poaceae: "cereal",
  Fabaceae: "legume",
  Solanaceae: "nightshade",
};

/** A small ploughed field, with the colour of the family of its crop. */
export function Plot({
  code,
  className = "",
}: {
  code: string;
  className?: string;
}) {
  const { crops } = useFarmMap();
  const crop = crops.find((crop) => crop.code === code);
  const tone = crop?.isPerennial
    ? "orchard"
    : (tones[crop?.family ?? ""] ?? "other");
  return (
    <span
      aria-hidden="true"
      data-tone={tone}
      className={`plot shrink-0 ${className}`}
    />
  );
}

/** The last seasons at a glance, on the page of the parcel. */
export function MiniStrip({ parcel }: { parcel: Parcel }) {
  return (
    <span className="flex gap-0.5">
      {parcel.seasons
        .slice(0, 5)
        .reverse()
        .map(({ id, code }) => (
          <Plot key={id} code={code} className="h-5 w-3 rounded-[0.2rem]" />
        ))}
    </span>
  );
}

type SeasonStripProps = {
  seasons: Season[];
  selectedId?: string;
  onSelect: (season: Season) => void;
};

/** The parcel through time. A year without crop leaves an empty plot. */
export function SeasonStrip({
  seasons,
  selectedId,
  onSelect,
}: SeasonStripProps) {
  const t = useTranslations("Rotation");
  const cropName = useCropName();
  const strip = useRef<HTMLOListElement>(null);
  const oldestFirst = seasons.toReversed();

  // Opens on the present, at the end.
  useEffect(() => {
    strip.current?.lastElementChild?.scrollIntoView({ block: "nearest" });
  }, [seasons]);

  return (
    <ol ref={strip} aria-label={t("strip")} className="season-strip">
      {oldestFirst.flatMap((season, index) => {
        const previous = oldestFirst[index - 1];
        const isRested =
          previous?.endDate &&
          daysBetween(previous.endDate, season.sowingDate) >= 365;
        const isRepeated = !isRested && previous?.code === season.code;
        return [
          isRested && (
            <li key={`${season.id}-rest`} className="w-16 shrink-0">
              <span className="block h-11 rounded-xl lg:h-14 border-2 border-dashed border-line" />
              <span className="mt-1.5 block text-center text-xs text-muted">
                {t("rest")}
              </span>
            </li>
          ),
          <li
            key={season.id}
            data-repeated={isRepeated}
            className="season min-w-20 flex-1"
          >
            <button
              type="button"
              aria-pressed={season.id === selectedId}
              onClick={() => onSelect(season)}
              className="group block w-full cursor-pointer rounded-xl text-center"
            >
              <Plot
                code={season.code}
                className="block h-11 rounded-xl lg:h-14 transition duration-200 group-hover:brightness-110 group-aria-pressed:outline-2 group-aria-pressed:outline-offset-2 group-aria-pressed:outline-ink"
              />
              <span className="mt-1.5 block truncate text-xs font-semibold">
                {cropName(season.code)}
              </span>
              <bdi className="block text-xs text-muted tabular-nums">
                {season.season.replace(/\d\d(\d\d)-\d\d(\d\d)/, "$1-$2")}
              </bdi>
            </button>
          </li>,
        ];
      })}
    </ol>
  );
}
