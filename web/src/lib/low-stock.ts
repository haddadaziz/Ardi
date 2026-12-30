import type { StockItem } from "./api";

/** Under the threshold that the manager chose. Without one, nothing is asked. */
export const isLowStock = (item: StockItem) =>
  !item.isArchived && item.lowStockThreshold > 0 && item.status !== "OK";
