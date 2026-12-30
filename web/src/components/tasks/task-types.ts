import type { Task, TaskType } from "@/lib/api";

/** In the order of a season. The last one suits a parcel and a herd. */
const parcelTypes: TaskType[] = [
  "SOWING",
  "FERTILIZATION",
  "IRRIGATION",
  "WEEDING",
  "PHYTO_TREATMENT",
  "HARVEST",
  "OTHER",
];
const herdTypes: TaskType[] = ["FEEDING", "CLEANING", "OTHER"];

export const typesFor = (isHerd: boolean) => (isHerd ? herdTypes : parcelTypes);

/** The value of the field "where": "parcel:…" or "herd:…". */
export const targetOf = ({
  parcelId,
  herdId,
}: Pick<Task, "parcelId" | "herdId">) =>
  parcelId ? `parcel:${parcelId}` : herdId ? `herd:${herdId}` : "";
