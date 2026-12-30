import { redirect } from "next/navigation";
import { BuildingEditor } from "@/components/livestock/building-editor";
import { requireMember } from "@/lib/session";

export default async function NewBuildingPage() {
  if ((await requireMember()).role !== "MANAGER") redirect("/elevage");
  return <BuildingEditor />;
}
