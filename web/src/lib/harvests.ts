import type { Dar, Parcel } from "./api";

/** The same rule as the API: allowed again on the day the interval ends. */
export const isBlockedOn = ({ treatedOn, endDate }: Dar, day: string) =>
  treatedOn <= day && day < endDate;

/** On a day shared by two crops, what is harvested is the one that ends. */
export const cropOn = ({ seasons }: Parcel, day: string) =>
  seasons.findLast(
    ({ sowingDate, endDate }) =>
      sowingDate <= day && (!endDate || endDate >= day),
  )?.code;
