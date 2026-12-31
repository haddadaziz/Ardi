import "server-only";
import type { CropIssue, HarvestLot, HarvestLotDetail, HerdHealthDetail, Task } from "./api";
import { callAsUser } from "./session";

/** Null for a task that does not exist: its page says so. */
export const readTask = (id: string) =>
  readOrNull<Task>(`/tasks/${encodeURIComponent(id)}`);

export const readTasksOf = async (target: "parcelId" | "herdId", id: string) =>
  (await readOrNull<Task[]>(`/tasks?${target}=${encodeURIComponent(id)}`)) ??
  [];

/** Every vaccination, treatment and visit of a herd, the latest first. */
export const readCares = async (herdId: string) =>
  (await readOrNull<Task[]>(
    `/tasks?isCare=true&herdId=${encodeURIComponent(herdId)}`,
  )) ?? [];

/** Null for a herd that does not exist: its page says so. */
export const readHerdHealth = (herdId: string) =>
  readOrNull<HerdHealthDetail>(`/herds/${encodeURIComponent(herdId)}/health`);

/** Empty for a parcel that does not exist: its page says so. */
export const readIssues = async (parcelId: string) =>
  (await readOrNull<CropIssue[]>(
    `/parcels/${encodeURIComponent(parcelId)}/issues`,
  )) ?? [];

/** Null for a lot that does not exist: its page says so. */
export const readLot = (id: string) =>
  readOrNull<HarvestLotDetail>(`/harvests/${encodeURIComponent(id)}`);

/** Those of the farm, or of one of its parcels. */
export const readLots = async (parcelId?: string) =>
  (await readOrNull<HarvestLot[]>(
    `/harvests${parcelId ? `?parcelId=${encodeURIComponent(parcelId)}` : ""}`,
  )) ?? [];

export async function readOrNull<T>(path: string): Promise<T | null> {
  const result = await callAsUser<T>(path);
  if (result.ok) return result.data;
  if ([400, 404].includes(result.error.statusCode)) return null;
  throw new Error(`${path} unavailable: ${result.error.code}`);
}
