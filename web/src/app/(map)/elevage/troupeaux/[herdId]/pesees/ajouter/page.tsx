import { WeighingForm } from "@/components/herd-production/weighing-form";
import { todayInMorocco } from "@/lib/days";
import { readGrowth } from "@/lib/herd-production";
import { readHerd } from "@/lib/livestock";

export default async function WeighingPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/pesees/ajouter">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  const [herd, growth] = await Promise.all([
    readHerd(herdId),
    readGrowth(herdId),
  ]);
  return (
    <WeighingForm
      herd={herd}
      growth={growth}
      animalId={typeof animal === "string" ? animal : undefined}
      today={todayInMorocco()}
    />
  );
}
