"use client";

import { useFarmMap } from "@/components/map/map-context";
import { useCropName } from "@/components/parcels/use-crop-name";

/** Every crop, in the order of its translated name. */
export function CropOptions() {
  const { crops } = useFarmMap();
  const cropName = useCropName();
  return crops
    .map(({ code }) => ({ code, name: cropName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ code, name }) => (
      <option key={code} value={code}>
        {name}
      </option>
    ));
}
