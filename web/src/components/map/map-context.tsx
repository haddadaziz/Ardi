"use client";

import { createContext, type Dispatch, useContext } from "react";
import type { Bounds } from "@/lib/geometry";
import type { Crop, Farm, Parcel, Position, User } from "@/lib/api";
import type { Draft, DraftAction } from "./draft";

type MapContextValue = {
  user: User;
  farm: Farm;
  /** Every parcel, archived ones included. */
  parcels: Parcel[];
  crops: Crop[];
  draft: Draft | null;
  changeDraft: Dispatch<DraftAction>;
  pointedId: string | null;
  point: (id: string | null) => void;
  goTo: (target: Position | Bounds) => void;
  /** Empty when the satellite photos are not configured. */
  esriKey: string;
};

export const MapContext = createContext<MapContextValue | null>(null);

/** What the map and the panels of its pages share. */
export function useFarmMap(): MapContextValue {
  const value = useContext(MapContext);
  if (!value) throw new Error("useFarmMap must be used inside MapShell");
  return value;
}
