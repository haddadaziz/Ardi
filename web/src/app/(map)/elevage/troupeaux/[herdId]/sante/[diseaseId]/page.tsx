import { redirect } from "next/navigation";
import { DiseaseForm } from "@/components/animal-health/disease-form";
import { todayInMorocco } from "@/lib/days";
import { readHerdHealth } from "@/lib/field-work";
import { readHerd } from "@/lib/livestock";

export default async function EditDiseasePage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/sante/[diseaseId]">) {
  const { herdId, diseaseId } = await params;
  const [herd, health] = await Promise.all([
    readHerd(herdId),
    readHerdHealth(herdId),
  ]);
  const disease = health?.diseases.find(({ id }) => id === diseaseId);
  if (!disease) redirect(`/elevage/troupeaux/${herdId}/sante`);
  return (
    <DiseaseForm
      key={disease.id}
      herd={herd}
      disease={disease}
      today={todayInMorocco()}
    />
  );
}
