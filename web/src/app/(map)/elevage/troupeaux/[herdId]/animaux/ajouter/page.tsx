import { AnimalForm } from "@/components/livestock/animal-form";
import { todayInMorocco } from "@/lib/days";
import { readHerd } from "@/lib/livestock";

export default async function AddAnimalPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/animaux/ajouter">) {
  const herd = await readHerd((await params).herdId);
  return <AnimalForm herd={herd} today={todayInMorocco()} />;
}
