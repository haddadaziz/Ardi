import { ProductionForm } from "@/components/herd-production/production-form";
import { todayInMorocco } from "@/lib/days";
import { readProduction } from "@/lib/herd-production";
import { readHerd } from "@/lib/livestock";

export default async function SaveProductionPage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/production/saisir">) {
  const [{ herdId }, { date }] = await Promise.all([params, searchParams]);
  const [herd, production] = await Promise.all([
    readHerd(herdId),
    readProduction(herdId),
  ]);
  return (
    <ProductionForm
      herd={herd}
      production={production}
      date={typeof date === "string" ? date : undefined}
      today={todayInMorocco()}
    />
  );
}
