import { useMessages, useTranslations } from "next-intl";
import { useCropName } from "@/components/parcels/use-crop-name";
import type { AnimalLot, Species } from "@/lib/api";

/** What a buyer calls the harvest: olives, and not the olive tree. */
export function useProductName(): (code: string) => string {
  const names = useMessages().Products as Record<string, string>;
  const cropName = useCropName();
  return (code) => names[code] ?? cropName(code);
}

/** Eggs, or the milk of a species. */
export function useAnimalProductName() {
  const t = useTranslations("AnimalProducts");
  return (type: AnimalLot["type"], species: Species) => t(type, { species });
}
