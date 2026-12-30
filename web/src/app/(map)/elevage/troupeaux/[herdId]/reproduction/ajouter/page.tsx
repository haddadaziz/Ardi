import { BreedingForm } from "@/components/herd-production/breeding-form";
import { todayInMorocco } from "@/lib/days";
import { readBreedings } from "@/lib/herd-production";
import { readHerd } from "@/lib/livestock";

export default async function AddBreedingPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/reproduction/ajouter">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  const [herd, breedings] = await Promise.all([
    readHerd(herdId),
    readBreedings(herdId),
  ]);
  return (
    <BreedingForm
      herd={herd}
      breedings={breedings}
      animalId={typeof animal === "string" ? animal : undefined}
      today={todayInMorocco()}
    />
  );
}
