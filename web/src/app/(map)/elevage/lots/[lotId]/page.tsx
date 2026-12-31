import { AnimalLotSheet } from "@/components/animal-lots/lot-sheet";
import { readAnimalLot } from "@/lib/herd-production";

export default async function AnimalLotPage({
  params,
}: PageProps<"/elevage/lots/[lotId]">) {
  return <AnimalLotSheet lot={await readAnimalLot((await params).lotId)} />;
}
