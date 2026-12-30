import type { Position } from "./api";
import type { Bounds } from "./geometry";

export type Place = { name: string; bounds: Bounds };

type Answer = {
  candidates?: {
    address: string;
    extent: { xmin: number; ymin: number; xmax: number; ymax: number };
  }[];
  error?: { message: string };
};

const SEARCH_URL =
  "https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates";

/** Places of Morocco. Their positions only move the map: Esri does not allow storing them. */
export async function findPlaces(
  text: string,
  esriKey: string,
): Promise<Place[]> {
  const query = new URLSearchParams({
    f: "json",
    SingleLine: text,
    // Western Sahara has its own code in the data of Esri.
    sourceCountry: "MAR,ESH",
    langCode: document.documentElement.lang,
    maxLocations: "4",
    token: esriKey,
  });
  const response = await fetch(`${SEARCH_URL}?${query}`, {
    signal: AbortSignal.timeout(10_000),
  });
  const { candidates, error } = (await response.json()) as Answer;
  // The service answers 200 even when it refuses the key.
  if (!candidates)
    throw new Error(error?.message ?? `Status ${response.status}`);
  return candidates.map(({ address, extent }) => ({
    name: address,
    bounds: [
      [extent.xmin, extent.ymin],
      [extent.xmax, extent.ymax],
    ],
  }));
}

/** Latitude then longitude, as phones and Google Maps give them. */
export function readCoordinates(text: string): Position | null {
  const match = /^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/.exec(text);
  if (!match) return null;
  const [latitude, longitude] = [Number(match[1]), Number(match[2])];
  return Math.abs(latitude) <= 85 && Math.abs(longitude) <= 180
    ? [longitude, latitude]
    : null;
}
