import { redirect } from "next/navigation";
import { PastSeason } from "@/components/rotation/past-season";
import { todayInMorocco } from "@/lib/days";
import { requireMember } from "@/lib/session";

export default async function AddSeasonPage({
  params,
}: PageProps<"/parcelles/[id]/rotation/ajouter">) {
  const [{ id }, { role }] = await Promise.all([params, requireMember()]);
  if (role !== "MANAGER") redirect(`/parcelles/${id}/rotation`);
  return <PastSeason id={id} today={todayInMorocco()} />;
}
