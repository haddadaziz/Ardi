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
