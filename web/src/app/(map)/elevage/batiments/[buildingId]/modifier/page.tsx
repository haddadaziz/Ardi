import { redirect } from "next/navigation";
import { EditBuilding } from "@/components/livestock/building-editor";
import { requireMember } from "@/lib/session";

export default async function EditBuildingPage({
  params,
}: PageProps<"/elevage/batiments/[buildingId]/modifier">) {
  const [{ buildingId }, { role }] = await Promise.all([
    params,
    requireMember(),
  ]);
  if (role !== "MANAGER") redirect(`/elevage/batiments/${buildingId}`);
  return <EditBuilding id={buildingId} />;
}
