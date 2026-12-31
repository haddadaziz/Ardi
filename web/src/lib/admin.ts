import type { Farm, User } from "./api";

/** What only an administrator reads. */
export type AdminOverview = {
  farms: number;
  activeFarms: number;
  newFarms: number;
  parcelHectares: number;
  managers: number;
  technicians: number;
  unverifiedAccounts: number;
  accountsWithoutFarm: number;
};

export type SupervisedAccount = Pick<
  User,
  "id" | "fullName" | "email" | "role" | "isEmailVerified" | "createdAt"
> & { lastSeenAt: string | null };

export type ListedAccount = SupervisedAccount & {
  farm: Pick<Farm, "id" | "name"> | null;
};

export type SupervisedFarm = Pick<Farm, "id" | "name" | "region" | "type"> & {
  managerName: string;
  members: number;
  parcels: number;
  createdAt: string;
  lastSeenAt: string | null;
};

export type SupervisedFarmDetail = SupervisedFarm & {
  description: string | null;
  parcelHectares: number;
  usage: Record<
    "buildings" | "herds" | "tasks" | "lots" | "pendingInvitations",
    number
  >;
  team: SupervisedAccount[];
};

export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageCount: number;
};

export type Filters = { search: string; choice: string; page: number };

type Params = Record<string, string | string[] | undefined>;

/** Anything unexpected in the address is ignored. */
export function readFilters(
  { recherche, filtre, page }: Params,
  choices: readonly string[],
): Filters {
  const number = Number(page);
  return {
    search: typeof recherche === "string" ? recherche.trim().slice(0, 100) : "",
    choice: choices.find((choice) => choice === filtre) ?? "",
    page: Number.isInteger(number) && number > 0 && number < 100_000 ? number : 1,
  };
}

/** For the API, which has its own name for the choice. */
export function queryOf(
  { search, choice, page }: Filters,
  choiceName: string,
): string {
  return new URLSearchParams({
    page: String(page),
    ...(search && { search }),
    ...(choice && { [choiceName]: choice }),
  }).toString();
}

/** The address of another page of the same results. */
export function linkTo(
  path: string,
  { search, choice }: Filters,
  page: number,
): string {
  const query = new URLSearchParams({
    ...(search && { recherche: search }),
    ...(choice && { filtre: choice }),
    ...(page > 1 && { page: String(page) }),
  }).toString();
  return query ? `${path}?${query}` : path;
}
