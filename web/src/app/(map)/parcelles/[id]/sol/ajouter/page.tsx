import { redirect } from "next/navigation";
import { SoilForm } from "@/components/soil/soil-form";
import { todayInMorocco } from "@/lib/days";
import { requireMember } from "@/lib/session";

export default async function AddSoilAnalysisPage({
  params,
}: PageProps<"/parcelles/[id]/sol/ajouter">) {
  const [{ id }, { role }] = await Promise.all([params, requireMember()]);
  if (role !== "MANAGER") redirect(`/parcelles/${id}/sol`);
  return <SoilForm id={id} today={todayInMorocco()} />;
}
