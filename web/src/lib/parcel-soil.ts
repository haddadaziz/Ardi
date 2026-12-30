import "server-only";
import type { ParcelSoil } from "./api";
import { callAsUser } from "./session";

/** Empty for a parcel that does not exist: its page says so. */
export async function readParcelSoil(
  parcelId: string,
  crop?: string,
): Promise<ParcelSoil> {
  const query = crop ? `?crop=${encodeURIComponent(crop)}` : "";
  const result = await callAsUser<ParcelSoil>(
    `/parcels/${encodeURIComponent(parcelId)}/soil-analyses${query}`,
  );
  if (result.ok) return result.data;
  // An unknown crop in the address: the one in place replaces it.
  if (crop && result.error.statusCode === 400) return readParcelSoil(parcelId);
  if ([400, 404].includes(result.error.statusCode)) {
    return { crop: null, analyses: [] };
  }
  throw new Error(`Soil analyses unavailable: ${result.error.code}`);
}
