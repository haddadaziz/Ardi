import "server-only";
import type { HerdDetail } from "./api";
import { callAsUser } from "./session";

/** Null for a herd that does not exist: its page says so. */
export async function readHerd(id: string): Promise<HerdDetail | null> {
  const result = await callAsUser<HerdDetail>(
    `/herds/${encodeURIComponent(id)}`,
  );
  if (result.ok) return result.data;
  if ([400, 404].includes(result.error.statusCode)) return null;
  throw new Error(`Herd unavailable: ${result.error.code}`);
}
