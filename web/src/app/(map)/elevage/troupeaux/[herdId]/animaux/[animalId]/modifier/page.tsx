import { redirect } from "next/navigation";
import { AnimalForm } from "@/components/livestock/animal-form";
import { todayInMorocco } from "@/lib/days";
import { readHerd } from "@/lib/livestock";
import { requireMember } from "@/lib/session";

export default async function EditAnimalPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/animaux/[animalId]/modifier">) {
  const [{ herdId, animalId }, { role }] = await Promise.all([
    params,
    requireMember(),
  ]);
  if (role !== "MANAGER") {
    redirect(`/elevage/troupeaux/${herdId}/animaux/${animalId}`);
  }
  return (
    <AnimalForm
      herd={await readHerd(herdId)}
      animalId={animalId}
      today={todayInMorocco()}
    />
  );
}
