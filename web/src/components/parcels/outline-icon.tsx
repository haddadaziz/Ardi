import type { Position } from "@/lib/api";
import { boundsOfPoints, toMetres } from "@/lib/geometry";

/** The real shape of the parcel, as a small drawing. */
export function OutlineIcon({
  corners,
  className = "",
}: {
  corners: Position[];
  className?: string;
}) {
  const flat = toMetres(corners, corners[0]);
  const [[west, south], [east, north]] = boundsOfPoints(flat);
  const size = Math.max(east - west, north - south) || 1;
  const points = flat
    .map(([x, y]) => [
      20 + ((x - (west + east) / 2) / size) * 30,
      20 - ((y - (south + north) / 2) / size) * 30,
    ])
    .map((point) => point.map((value) => value.toFixed(1)).join(","))
    .join(" ");

  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <polygon
        points={points}
        className="fill-lime/20 stroke-lime stroke-2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
