import { ParcelHarvests } from "@/components/harvests/harvest-panel";
import { readLots } from "@/lib/field-work";

export default async function ParcelHarvestsPage({
  params,
}: PageProps<"/parcelles/[id]/recoltes">) {
  const { id } = await params;
  return <ParcelHarvests id={id} lots={await readLots(id)} />;
}
