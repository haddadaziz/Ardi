import { ProductionPanel } from "@/components/herd-production/production-panel";
import { todayInMorocco } from "@/lib/days";
import { readProduction } from "@/lib/herd-production";

export default async function ProductionPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/production">) {
  const { herdId } = await params;
  return (
    <ProductionPanel
      herdId={herdId}
      production={await readProduction(herdId)}
      today={todayInMorocco()}
    />
  );
}
