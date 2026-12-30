import { BuildingSheet } from "@/components/livestock/building-sheet";

export default async function BuildingPage({
  params,
}: PageProps<"/elevage/batiments/[buildingId]">) {
  return <BuildingSheet id={(await params).buildingId} />;
}
