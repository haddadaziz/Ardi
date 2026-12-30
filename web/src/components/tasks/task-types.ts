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
const careTypes: TaskType[] = ["VACCINATION", "VET_TREATMENT", "VET_VISIT"];
const herdTypes: TaskType[] = [...careTypes, "FEEDING", "CLEANING", "OTHER"];

/** What the health record of a herd is made of. */
export const isCare = (type: string) => careTypes.some((care) => care === type);

/** Something stays in the animal: its products wait before they are sold. */
export const hasWithdrawal = (type: string) =>
  type === "VACCINATION" || type === "VET_TREATMENT";

export const typesFor = (isHerd: boolean) => (isHerd ? herdTypes : parcelTypes);

/** The value of the field "where": "parcel:…" or "herd:…". */
export const targetOf = ({
  parcelId,
  herdId,
}: Pick<Task, "parcelId" | "herdId">) =>
  parcelId ? `parcel:${parcelId}` : herdId ? `herd:${herdId}` : "";
