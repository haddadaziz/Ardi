import { DiseaseForm } from "@/components/animal-health/disease-form";
import { todayInMorocco } from "@/lib/days";
import { readHerd } from "@/lib/livestock";

export default async function ReportDiseasePage({
  params,
  searchParams,
}: PageProps<"/elevage/troupeaux/[herdId]/sante/signaler">) {
  const [{ herdId }, { animal }] = await Promise.all([params, searchParams]);
  return (
    <DiseaseForm
      herd={await readHerd(herdId)}
      animalId={typeof animal === "string" ? animal : undefined}
      today={todayInMorocco()}
    />
  );
}
