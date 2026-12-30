import { redirect } from "next/navigation";
import { PastSeason } from "@/components/rotation/past-season";
import { todayInMorocco } from "@/lib/days";
import { requireMember } from "@/lib/session";

export default async function EditSeasonPage({
  params,
}: PageProps<"/parcelles/[id]/rotation/[seasonId]">) {
  const [{ id, seasonId }, { role }] = await Promise.all([
    params,
    requireMember(),
  ]);
  if (role !== "MANAGER") redirect(`/parcelles/${id}/rotation`);
  return <PastSeason id={id} seasonId={seasonId} today={todayInMorocco()} />;
}
