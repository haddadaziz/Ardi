import { ItemSheet } from "@/components/stock/item-sheet";
import { readStockItem } from "@/lib/stock";

export default async function StockItemPage({
  params,
}: PageProps<"/stocks/[itemId]">) {
  return <ItemSheet item={await readStockItem((await params).itemId)} />;
}
