import { redirect } from "next/navigation";
import { NextSeason } from "@/components/rotation/next-season";
import { todayInMorocco } from "@/lib/days";
import { readNextCrops } from "@/lib/next-crops";
import { requireMember } from "@/lib/session";

export default async function NextSeasonPage({
  params,
  searchParams,
}: PageProps<"/parcelles/[id]/saison-suivante">) {
  const [{ id }, { culture }, { role }] = await Promise.all([
    params,
    searchParams,
    requireMember(),
  ]);
  if (role !== "MANAGER") redirect(`/parcelles/${id}/rotation`);
  return (
    <NextSeason
      id={id}
      next={await readNextCrops(id)}
      chosen={typeof culture === "string" ? culture : ""}
      today={todayInMorocco()}
    />
  );
}
