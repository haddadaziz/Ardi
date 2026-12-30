"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import type { Position } from "@/lib/api";
import { findPlaces, type Place, readCoordinates } from "@/lib/places";

/** Finds the field on the map: by its village, by coordinates, or where the person stands. */
export function PlaceSearch() {
  const t = useTranslations("Draw");
  const { goTo, esriKey } = useFarmMap();
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState<
    "noPlace" | "searchFailed" | "locateFailed" | null
  >(null);
  const [isBusy, setIsBusy] = useState(false);

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("place")).trim();
    if (!text || isBusy) return;
    setError(null);
    setPlaces([]);
    const coordinates = readCoordinates(text);
    if (coordinates) return goTo(coordinates);
    if (!esriKey) return setError("noPlace");

    setIsBusy(true);
    try {
      const found = await findPlaces(text, esriKey);
      if (found.length === 0) setError("noPlace");
      else if (found.length === 1) goTo(found[0].bounds);
      else setPlaces(found);
    } catch (reason) {
      console.error("Search failed", reason);
      setError("searchFailed");
    }
    setIsBusy(false);
  }

  function locate() {
    setError(null);
    if (!navigator.geolocation) return setError("locateFailed");
    setIsBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setIsBusy(false);
        goTo([coords.longitude, coords.latitude] satisfies Position);
      },
      () => {
        setIsBusy(false);
        setError("locateFailed");
      },
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  }

  return (
    <search>
      <form onSubmit={search} aria-busy={isBusy} className="flex gap-2">
        <input
          name="place"
          aria-label={t("search")}
          placeholder={t(esriKey ? "searchPlaceholder" : "searchCoordinates")}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={100}
          className="h-control min-w-0 grow rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 outline-none placeholder:text-muted hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20"
        />
        <RoundButton type="submit" label={t("go")} isBusy={isBusy}>
          <Icon path="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4" />
        </RoundButton>
        <RoundButton
          type="button"
          label={t("locate")}
          isBusy={isBusy}
          onClick={locate}
        >
          <Icon path="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 3v4M12 17v4M3 12h4M17 12h4" />
        </RoundButton>
      </form>
      <p role="status" className="mt-2 text-sm text-alert empty:hidden">
        {error && t(error)}
      </p>
      {places.length > 0 && (
        <ul className="mt-2 animate-reveal">
          {places.map(({ name, bounds }, index) => (
            <li key={index}>
              <button
                type="button"
                onClick={() => goTo(bounds)}
                className="min-h-10 w-full cursor-pointer truncate rounded-xl px-3 text-start transition-colors duration-200 hover:bg-surface"
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </search>
  );
}

function RoundButton(props: {
  type: "submit" | "button";
  label: string;
  isBusy: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type={props.type}
      onClick={props.onClick}
      aria-label={props.label}
      title={props.label}
      aria-disabled={props.isBusy}
      className="grid size-control shrink-0 cursor-pointer place-items-center rounded-2xl border border-line text-ink transition duration-200 hover:border-muted hover:bg-surface active:scale-95 aria-disabled:opacity-50"
    >
      {props.children}
    </button>
  );
}
