import { useMessages } from "next-intl";
import { useCallback } from "react";

/** A crop added to the database before its translation shows its code. */
export function useCropName(): (code: string) => string {
  const names = useMessages().CropNames as Record<string, string>;
  return useCallback((code) => names[code] ?? code, [names]);
}
