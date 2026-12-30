import "server-only";
import type { NextCrops } from "./api";
import { callAsUser } from "./session";

/** Empty for a parcel that does not exist: its page says so. */
export async function readNextCrops(parcelId: string): Promise<NextCrops> {
  const result = await callAsUser<NextCrops>(
    `/parcels/${encodeURIComponent(parcelId)}/next-crops`,
  );
  if (result.ok) return result.data;
  if ([400, 404].includes(result.error.statusCode)) {
    return { suggestions: [], crops: [] };
  }
  throw new Error(`Next crops unavailable: ${result.error.code}`);
}
