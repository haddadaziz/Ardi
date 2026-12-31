import { StockLot } from "@/components/harvests/stock-form";
import { todayInMorocco } from "@/lib/days";
import { readLot } from "@/lib/field-work";

export default async function StockLotPage({
  params,
}: PageProps<"/recoltes/[lotId]/stock">) {
  return (
    <StockLot
      lot={await readLot((await params).lotId)}
      today={todayInMorocco()}
    />
  );
}
