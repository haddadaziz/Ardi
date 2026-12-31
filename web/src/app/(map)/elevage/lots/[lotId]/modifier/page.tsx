import { EditAnimalLot } from "@/components/animal-lots/lot-form";
import { todayInMorocco } from "@/lib/days";
import { readAnimalLot, readProduction } from "@/lib/herd-production";

export default async function EditAnimalLotPage({
  params,
}: PageProps<"/elevage/lots/[lotId]/modifier">) {
  const lot = await readAnimalLot((await params).lotId);
  return (
    <EditAnimalLot
      lot={lot}
      production={lot && (await readProduction(lot.herdId))}
      today={todayInMorocco()}
    />
  );
}
