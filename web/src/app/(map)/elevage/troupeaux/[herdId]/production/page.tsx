import { ProductionPanel } from "@/components/herd-production/production-panel";
import { todayInMorocco } from "@/lib/days";
import { readAnimalLots, readProduction } from "@/lib/herd-production";

export default async function ProductionPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/production">) {
  const { herdId } = await params;
  const [production, lots] = await Promise.all([
    readProduction(herdId),
    readAnimalLots(herdId),
  ]);
  return (
    <ProductionPanel
      herdId={herdId}
      production={production}
      lots={lots}
      today={todayInMorocco()}
    />
  );
}
