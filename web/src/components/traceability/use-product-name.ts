import { useMessages } from "next-intl";
import { useCropName } from "@/components/parcels/use-crop-name";

/** What a buyer calls the harvest: olives, and not the olive tree. */
export function useProductName(): (code: string) => string {
  const names = useMessages().Products as Record<string, string>;
  const cropName = useCropName();
  return (code) => names[code] ?? cropName(code);
}
