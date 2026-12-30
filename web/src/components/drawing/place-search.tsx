"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { openShortLink } from "@/app/place-actions";
import { Icon } from "@/components/map/map-controls";
import { useFarmMap } from "@/components/map/map-context";
import { Button } from "@/components/ui/button";
import {
  findLink,
  isShortLink,
  readCoordinates,
  readMapLink,
} from "@/lib/map-links";
import { findPlaces, type Place } from "@/lib/places";

type SearchError = "noPlace" | "noLink" | "searchFailed" | "locateFailed";

/** Finds the field on the map: by standing there, by its village, or by a shared link. */
export function PlaceSearch() {
  const t = useTranslations("Draw");
  const { goTo, here, startLocating, esriKey } = useFarmMap();
  const [places, setPlaces] = useState<Place[]>([]);
  const [error, setError] = useState<SearchError | null>(null);
  const [busy, setBusy] = useState<"searching" | "locating" | null>(null);

  async function search(text: string): Promise<SearchError | null> {
    const coordinates = readCoordinates(text);
    if (coordinates) {
      goTo(coordinates);
      return null;
    }
    let name = text;
    const link = findLink(text);
    if (link) {
      const place = isShortLink(link)
        ? await openShortLink(link.href)
        : readMapLink(link.href);
      if (!place) return "noLink";
      if ("position" in place) {
        goTo(place.position);
        return null;
      }
      name = place.name;
    }
    if (!esriKey) return "noPlace";
    const found = await findPlaces(name, esriKey);
    if (found.length === 1) goTo(found[0].bounds);
    else setPlaces(found);
    return found.length === 0 ? "noPlace" : null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("place")).trim();
    if (!text || busy) return;
    setError(null);
    setPlaces([]);
    setBusy("searching");
    try {
      setError(await search(text));
    } catch (reason) {
      console.error("Search failed", reason);
      setError("searchFailed");
    }
    setBusy(null);
  }

  async function locate() {
    if (busy) return;
    setError(null);
    setPlaces([]);
    setBusy("locating");
    const position = await startLocating();
    if (position) goTo(position.at);
    else setError("locateFailed");
    setBusy(null);
  }

  return (
    <search className="block space-y-3">
      <Button variant="outline" onClick={locate} pending={busy === "locating"}>
        {busy !== "locating" && (
          <Icon path="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10M12 3v4M12 17v4M3 12h4M17 12h4" />
        )}
        {t("locate")}
      </Button>
      <form
        onSubmit={submit}
        aria-busy={busy === "searching"}
        className="flex gap-2"
      >
        <input
          name="place"
          aria-label={t("search")}
          placeholder={t(esriKey ? "searchPlaceholder" : "searchCoordinates")}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={2000}
          className="h-control min-w-0 grow rounded-2xl border border-field bg-surface px-4 transition-colors duration-200 outline-none placeholder:text-muted hover:border-muted focus:border-lime focus:ring-3 focus:ring-lime/20"
        />
        <button
          type="submit"
          aria-label={t("go")}
          title={t("go")}
          aria-disabled={busy !== null}
          className="grid size-control shrink-0 cursor-pointer place-items-center rounded-2xl border border-line text-ink transition duration-200 hover:border-muted hover:bg-surface active:scale-95 aria-disabled:opacity-50"
        >
          <Icon path="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20 20l-4-4" />
        </button>
      </form>
      <div role="status" className="text-sm text-pretty">
        {error ? (
          <p className="animate-reveal text-alert">{t(error)}</p>
        ) : (
          places.length === 0 &&
          !here && <p className="text-muted">{t("shareHint")}</p>
        )}
      </div>
      {places.length > 0 && (
        <ul className="animate-reveal">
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
