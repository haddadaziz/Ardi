import type { Position } from "./api";

const DEGREES = String.raw`-?\d{1,3}(?:\.\d+)?`;
const PAIR = String.raw`(${DEGREES})\s*,\s*(${DEGREES})`;

/** In order of trust: the pin, then what was searched, then the center of the view. */
const patterns = [
  new RegExp(`!3d(${DEGREES})!4d(${DEGREES})`),
  new RegExp(
    `[?&](?:q|query|ll|sll|center|destination|daddr)=(?:loc:)?${PAIR}`,
  ),
  new RegExp(`/maps/(?:search|place|dir)/(?:[^/]*/)?${PAIR}`),
  new RegExp(`@${PAIR}`),
];

export type MapLink = { position: Position } | { name: string };

/** Reads the place in an address of Google Maps, or only its name. */
export function readMapLink(link: string): MapLink | null {
  const text = decode(link);
  const name = (
    /[?&]q=([^&]+)/.exec(text)?.[1] ?? /\/maps\/place\/([^/?]+)/.exec(text)?.[1]
  )?.trim();
  // A pin without a name is called by its coordinates.
  const named = name && readCoordinates(name);
  if (named) return { position: named };
  for (const pattern of patterns) {
    const match = pattern.exec(text);
    const position = match && toPosition(Number(match[1]), Number(match[2]));
    if (position) return { position };
  }
  return name ? { name: name.slice(0, 100) } : null;
}

/** Latitude then longitude, as phones and Google Maps give them: 32.30, -9.23 or 32°18'N 9°14'W. */
export function readCoordinates(text: string): Position | null {
  const plain = new RegExp(
    String.raw`^\(?(${DEGREES})\s*[,;\s]\s*(${DEGREES})\)?$`,
  ).exec(text);
  if (plain) return toPosition(Number(plain[1]), Number(plain[2]));

  const angle = String.raw`(\d{1,3})°\s*(?:(\d{1,2}(?:\.\d+)?)['′’]\s*)?(?:(\d{1,2}(?:\.\d+)?)["″”]\s*)?`;
  const turned = new RegExp(`^${angle}([NS])[,\\s]*${angle}([EWO])$`, "i").exec(
    text,
  );
  if (!turned) return null;
  const read = (start: number) =>
    Number(turned[start]) +
    Number(turned[start + 1] ?? 0) / 60 +
    Number(turned[start + 2] ?? 0) / 3600;
  const isSouth = turned[4].toUpperCase() === "S";
  const isWest = turned[8].toUpperCase() !== "E";
  return toPosition(read(1) * (isSouth ? -1 : 1), read(5) * (isWest ? -1 : 1));
}

/** The address in a shared text, which often starts with the name of the place. */
export function findLink(text: string): URL | null {
  const found = /https?:\/\/\S+/.exec(text)?.[0];
  return found && URL.canParse(found) ? new URL(found) : null;
}

/** Links shortened by the Share button: only their redirection tells the place. */
export function isShortLink(link: URL): boolean {
  return (
    link.origin === "https://maps.app.goo.gl" ||
    (link.origin === "https://goo.gl" && link.pathname.startsWith("/maps/"))
  );
}

function toPosition(latitude: number, longitude: number): Position | null {
  return Math.abs(latitude) <= 85 && Math.abs(longitude) <= 180
    ? [longitude, latitude]
    : null;
}

function decode(link: string): string {
  try {
    return decodeURIComponent(link.replaceAll("+", " "));
  } catch {
    return link;
  }
}
