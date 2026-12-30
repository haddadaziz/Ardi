"use client";

import { createContext, type Dispatch, use, useContext } from "react";
import type { Bounds } from "@/lib/geometry";
import type {
  ActiveCrop,
  Building,
  Crop,
  Farm,
  Herd,
  HerdHealth,
  Parcel,
  Position,
  StockItem,
  Task,
  User,
  Weather,
} from "@/lib/api";
import type { Draft, DraftAction } from "./draft";
import type { MyPosition } from "./use-my-position";

/** A building being placed on the map. Its position is empty until the first touch. */
export type Placing = { at: Position | null };

export type Place = { parcelId: string | null; herdId: string | null };

type MapContextValue = {
  user: User;
  farm: Farm;
  /** Every parcel, archived ones included. */
  parcels: Parcel[];
  crops: Crop[];
  buildings: Building[];
  herds: Herd[];
  /** One for each herd. */
  health: HerdHealth[];
  /** Every item, archived ones included. */
  stock: StockItem[];
  /** Those that remain to do, the oldest first. */
  tasks: Task[];
  /** Read with useWeather. */
  weather: Promise<Weather | null>;
  placing: Placing | null;
  /** Null when no building is being placed. */
  setPlacing: (placing: Placing | null) => void;
  draft: Draft | null;
  changeDraft: Dispatch<DraftAction>;
  /** Shows another crop on the open parcel, such as the one of a past season. */
  previewCrop: (crop: ActiveCrop | null) => void;
  pointedId: string | null;
  point: (id: string | null) => void;
  /** The parcel or the herd of a page that has none in its address, such as a task. */
  showPlace: (place: Place | null) => void;
  goTo: (target: Position | Bounds) => void;
  /** Where the person stands, once they asked for it. */
  here: MyPosition | null;
  startLocating: () => Promise<MyPosition | null>;
  stopLocating: () => void;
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

/**
 * Null when the forecasts cannot be read. They come after the rest of the page: whoever
 * uses this needs a Suspense around.
 */
export const useWeather = (): Weather | null => use(useFarmMap().weather);
