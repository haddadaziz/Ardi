import type { Polygon, Position } from "./api";

/** Closes the outline sent by a form. The API checks everything else. */
export function readOutline(
  corners: FormDataEntryValue | null,
): Polygon | null {
  try {
    const positions = JSON.parse(String(corners)) as Position[];
    return { type: "Polygon", coordinates: [[...positions, positions[0]]] };
  } catch {
    return null;
  }
}
