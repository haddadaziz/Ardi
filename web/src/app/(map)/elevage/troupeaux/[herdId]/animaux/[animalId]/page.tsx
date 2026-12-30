import { AnimalSheet } from "@/components/livestock/animal-sheet";
import { readHerd } from "@/lib/livestock";

export default async function AnimalPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/animaux/[animalId]">) {
  const { herdId, animalId } = await params;
  return <AnimalSheet herd={await readHerd(herdId)} id={animalId} />;
}
