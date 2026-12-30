import { HarvestPanel } from "@/components/harvests/harvest-panel";
import { readLots } from "@/lib/field-work";

export default async function HarvestsPage() {
  return <HarvestPanel lots={await readLots()} />;
}
