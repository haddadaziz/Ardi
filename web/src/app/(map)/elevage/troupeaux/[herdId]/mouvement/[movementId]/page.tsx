import { PriceForm } from "@/components/livestock/price-form";
import { readHerd } from "@/lib/livestock";

export default async function MovementPricePage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/mouvement/[movementId]">) {
  const { herdId, movementId } = await params;
  return <PriceForm herd={await readHerd(herdId)} movementId={movementId} />;
}
