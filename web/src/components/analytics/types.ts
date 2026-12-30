import type { ProfitTotals } from "@/lib/api";

/** A parcel or a crop, ready to be shown. */
export type ResultRow = ProfitTotals & {
  key: string;
  name: string;
  /** The crops of a parcel, or the parcels of a crop. */
  detail: string;
  /** Empty for a crop. */
  parcelId: string | null;
};

export type Measure = "margin" | "costs" | "water";
