import "server-only";
import type {
  AnimalLot,
  Breeding,
  HerdFeeding,
  HerdGrowth,
  HerdProduction,
} from "./api";
import { readOrNull } from "./field-work";

const herdPath = (id: string) => `/herds/${encodeURIComponent(id)}`;

/** Null for a herd that does not exist: its page says so. */
export const readFeeding = (herdId: string) =>
  readOrNull<HerdFeeding>(`${herdPath(herdId)}/feeding`);

export const readBreedings = (herdId: string) =>
  readOrNull<Breeding[]>(`${herdPath(herdId)}/breedings`);

export const readProduction = (herdId: string) =>
  readOrNull<HerdProduction>(`${herdPath(herdId)}/productions`);

export const readGrowth = (herdId: string) =>
  readOrNull<HerdGrowth>(`${herdPath(herdId)}/weighings`);

/** Null for a lot that does not exist: its page says so. */
export const readAnimalLot = (id: string) =>
  readOrNull<AnimalLot>(`/animal-lots/${encodeURIComponent(id)}`);

/** The eggs and the milk of the farm, or of one of its herds. */
export const readAnimalLots = async (herdId?: string) =>
  (await readOrNull<AnimalLot[]>(
    `/animal-lots${herdId ? `?herdId=${encodeURIComponent(herdId)}` : ""}`,
  )) ?? [];

/** The births to come in the whole farm, the closest first. */
export const readExpectedBirths = async () =>
  (await readOrNull<Breeding[]>("/breedings")) ?? [];
