import { AnimalLotForm } from "@/components/animal-lots/lot-form";
import { todayInMorocco } from "@/lib/days";
import { readAnimalLots, readProduction } from "@/lib/herd-production";

export default async function NewAnimalLotPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/production/lot">) {
  const { herdId } = await params;
  const [production, others] = await Promise.all([
    readProduction(herdId),
    readAnimalLots(herdId),
  ]);
  return (
    <AnimalLotForm
      herdId={herdId}
      production={production}
      others={others}
      today={todayInMorocco()}
    />
  );
}
