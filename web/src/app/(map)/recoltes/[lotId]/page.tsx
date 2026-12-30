import { LotSheet } from "@/components/harvests/lot-sheet";
import { readLot } from "@/lib/field-work";

export default async function LotPage({
  params,
}: PageProps<"/recoltes/[lotId]">) {
  return <LotSheet lot={await readLot((await params).lotId)} />;
}
