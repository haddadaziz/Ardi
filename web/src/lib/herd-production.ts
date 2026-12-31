import "server-only";
import type { Breeding, HerdFeeding, HerdGrowth, HerdProduction } from "./api";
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

/** The births to come in the whole farm, the closest first. */
export const readExpectedBirths = async () =>
  (await readOrNull<Breeding[]>("/breedings")) ?? [];
