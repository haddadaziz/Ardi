import { MovementForm } from "@/components/livestock/movement-form";
import { todayInMorocco } from "@/lib/days";
import { readHerd } from "@/lib/livestock";

export default async function MovementPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/mouvement">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  return (
    <MovementForm
      herd={await readHerd(herdId)}
      animalId={typeof animal === "string" ? animal : undefined}
      today={todayInMorocco()}
    />
  );
}
