import "server-only";
import type { StockItemDetail } from "./api";
import { callAsUser } from "./session";

/** Null for an item that does not exist: its page says so. */
export async function readStockItem(
  id: string,
): Promise<StockItemDetail | null> {
  const result = await callAsUser<StockItemDetail>(
    `/stock/items/${encodeURIComponent(id)}`,
  );
  if (result.ok) return result.data;
  if ([400, 404].includes(result.error.statusCode)) return null;
  throw new Error(`Stock item unavailable: ${result.error.code}`);
}
