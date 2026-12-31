import type { HerdTotals } from "@/lib/api";

export type Group = "parcels" | "crops" | "herds";
export type Measure = "margin" | "costs" | "water";
export type CostKind = "inputs" | "purchases" | "feed" | "care" | "labor";

/** The costs of each group, in the order of the chart and of the table. */
export const COSTS: Record<Group, CostKind[]> = {
  parcels: ["inputs", "labor"],
  crops: ["inputs", "labor"],
  herds: ["purchases", "feed", "care", "labor"],
};

/** A parcel, a crop or a herd, ready to be shown. */
export type ResultRow = {
  key: string;
  name: string;
  /** The crops of a parcel, the parcels of a crop, or the species of a herd. */
  detail: string;
  /** Its page, if it has one. */
  href: string | null;
  /** To light it up on the map. */
  parcelId: string | null;
  revenue: number;
  costs: Partial<Record<CostKind, number>>;
  /** All of them. */
  cost: number;
  margin: number;
  waterM3: number;
  /** Of a kilo, a liter or an egg. Empty when nobody can tell yet. */
  unitCost: number | null;
  unit: HerdTotals["product"];
  /** Nothing was harvested yet, or nothing was sold. */
  isGrowing: boolean;
};
