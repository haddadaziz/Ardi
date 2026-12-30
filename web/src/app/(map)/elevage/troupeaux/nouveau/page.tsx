import { redirect } from "next/navigation";
import { HerdForm } from "@/components/livestock/herd-form";
import { todayInMorocco } from "@/lib/days";
import { requireMember } from "@/lib/session";

export default async function NewHerdPage({
  searchParams,
}: PageProps<"/elevage/troupeaux/nouveau">) {
  const [{ batiment }, { role }] = await Promise.all([
    searchParams,
    requireMember(),
  ]);
  if (role !== "MANAGER") redirect("/elevage");
  return (
    <HerdForm
      buildingId={typeof batiment === "string" ? batiment : undefined}
      today={todayInMorocco()}
    />
  );
}
