import { AnimalLotsPanel } from "@/components/animal-lots/lots-panel";
import { readAnimalLots } from "@/lib/herd-production";

export default async function AnimalLotsPage() {
  return <AnimalLotsPanel lots={await readAnimalLots()} />;
}
