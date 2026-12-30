import { redirect } from "next/navigation";
import { SoilForm } from "@/components/soil/soil-form";
import { todayInMorocco } from "@/lib/days";
import { readParcelSoil } from "@/lib/parcel-soil";
import { requireMember } from "@/lib/session";

export default async function EditSoilAnalysisPage({
  params,
}: PageProps<"/parcelles/[id]/sol/[analysisId]">) {
  const [{ id, analysisId }, { role }] = await Promise.all([
    params,
    requireMember(),
  ]);
  if (role !== "MANAGER") redirect(`/parcelles/${id}/sol`);
  const { analyses } = await readParcelSoil(id);
  const analysis = analyses.find(({ id }) => id === analysisId);
  if (!analysis) redirect(`/parcelles/${id}/sol`);
  return <SoilForm id={id} analysis={analysis} today={todayInMorocco()} />;
}
