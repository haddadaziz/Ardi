import { redirect } from "next/navigation";
import { EditHerd } from "@/components/livestock/herd-form";
import { requireMember } from "@/lib/session";

export default async function EditHerdPage({
  params,
}: PageProps<"/elevage/troupeaux/[herdId]/modifier">) {
  const [{ herdId }, { role }] = await Promise.all([params, requireMember()]);
  if (role !== "MANAGER") redirect(`/elevage/troupeaux/${herdId}`);
  return <EditHerd id={herdId} />;
}
