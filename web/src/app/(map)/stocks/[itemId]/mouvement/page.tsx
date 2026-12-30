import { StockMovementForm } from "@/components/stock/movement-form";
import { todayInMorocco } from "@/lib/days";
import { readStockItem } from "@/lib/stock";

export default async function StockMovementPage({
  params,
  searchParams,
}: PageProps<"/stocks/[itemId]/mouvement">) {
  const [{ itemId }, { type }] = await Promise.all([params, searchParams]);
  return (
    <StockMovementForm
      item={await readStockItem(itemId)}
      reason={typeof type === "string" ? type : undefined}
      today={todayInMorocco()}
    />
  );
}
