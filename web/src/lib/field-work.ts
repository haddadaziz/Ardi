import "server-only";
import type { CropIssue, Task } from "./api";
import { callAsUser } from "./session";

/** Null for a task that does not exist: its page says so. */
export const readTask = (id: string) =>
  readOrNull<Task>(`/tasks/${encodeURIComponent(id)}`);

export const readTasksOf = async (target: "parcelId" | "herdId", id: string) =>
  (await readOrNull<Task[]>(`/tasks?${target}=${encodeURIComponent(id)}`)) ??
  [];

/** Empty for a parcel that does not exist: its page says so. */
export const readIssues = async (parcelId: string) =>
  (await readOrNull<CropIssue[]>(
    `/parcels/${encodeURIComponent(parcelId)}/issues`,
  )) ?? [];

async function readOrNull<T>(path: string): Promise<T | null> {
  const result = await callAsUser<T>(path);
  if (result.ok) return result.data;
  if ([400, 404].includes(result.error.statusCode)) return null;
  throw new Error(`${path} unavailable: ${result.error.code}`);
}
