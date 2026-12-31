"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Building, HerdDetail } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const buildingPath = (id: string) => `/buildings/${encodeURIComponent(id)}`;
const herdPath = (id: string, rest = "") =>
  `/herds/${encodeURIComponent(id)}${rest}`;

/** An empty field is a piece of information that is not known. */
const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

/** An empty number must be refused, not read as zero. */
const readNumber = (form: FormData, name: string) => {
  const text = read(form, name);
  return text === undefined ? undefined : Number(text);
};

export async function saveBuilding(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const result = await callAsUser<Building>(
    id ? buildingPath(id) : "/buildings",
    {
      method: id ? "PATCH" : "POST",
      body: {
        name: form.get("name"),
        type: form.get("type"),
        capacity: readNumber(form, "capacity"),
        longitude: readNumber(form, "longitude"),
        latitude: readNumber(form, "latitude"),
      },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(`/elevage/batiments/${result.data.id}`);
}

export async function saveHerd(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const identity = {
    name: form.get("name"),
    breed: read(form, "breed") ?? null,
    origin: read(form, "origin") ?? null,
    buildingId: read(form, "buildingId") ?? null,
  };
  const quantity = readNumber(form, "quantity");
  const result = await callAsUser<HerdDetail>(id ? herdPath(id) : "/herds", {
    method: id ? "PATCH" : "POST",
    body: id
      ? identity
      : {
          ...identity,
          species: form.get("species"),
          tracking: form.get("tracking"),
          ...(quantity !== undefined && {
            entry: {
              type: form.get("entryType"),
              date: form.get("date"),
              quantity,
              amount: readNumber(form, "amount"),
            },
          }),
        },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/elevage/troupeaux/${result.data.id}`);
}

export async function recordMovement(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const animalIds = form.getAll("animalIds");
  const result = await callAsUser(herdPath(herdId, "/movements"), {
    method: "POST",
    body: {
      type: form.get("type"),
      date: form.get("date"),
      quantity: readNumber(form, "quantity"),
      animalIds: animalIds.length > 0 ? animalIds : undefined,
      toHerdId: read(form, "toHerdId"),
      amount: readNumber(form, "amount"),
      notes: read(form, "notes"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/elevage/troupeaux/${herdId}`);
}

/** An empty price is one that is not known. */
export async function priceMovement(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const id = encodeURIComponent(String(form.get("id")));
  const result = await callAsUser(herdPath(herdId, `/movements/${id}`), {
    method: "PATCH",
    body: { amount: readNumber(form, "amount") ?? null },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/elevage/troupeaux/${herdId}`);
}

export async function saveAnimal(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const id = read(form, "id");
  const result = await callAsUser(
    herdPath(herdId, `/animals${id ? `/${encodeURIComponent(id)}` : ""}`),
    {
      method: id ? "PUT" : "POST",
      body: {
        tagNumber: form.get("tagNumber"),
        nationalId: read(form, "nationalId"),
        name: read(form, "name"),
        breed: read(form, "breed"),
        sex: form.get("sex"),
        birthDate: read(form, "birthDate"),
        motherId: read(form, "motherId"),
        ...(!id && {
          entryType: form.get("entryType"),
          entryDate: read(form, "entryDate"),
          amount: readNumber(form, "amount"),
        }),
      },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(`/elevage/troupeaux/${herdId}${id ? `/animaux/${id}` : ""}`);
}

const photoPath = (herdId: string, animalId: string) =>
  herdPath(herdId, `/animals/${encodeURIComponent(animalId)}/photo`);

/** These return the code of the error, if there is one. */
export async function saveAnimalPhoto(
  herdId: string,
  animalId: string,
  form: FormData,
) {
  const result = await callAsUser(photoPath(herdId, animalId), {
    method: "PUT",
    body: form.get("photo"),
  });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

export async function removeAnimalPhoto(herdId: string, animalId: string) {
  const result = await callAsUser(photoPath(herdId, animalId), {
    method: "DELETE",
  });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

/** Leads the herd to a parcel, or home when no parcel is chosen. */
export async function saveGrazing(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const parcelId = read(form, "parcelId");
  const grazingId = read(form, "grazingId");
  const date = form.get("date");
  const result =
    !parcelId && grazingId
      ? await callAsUser(
          herdPath(herdId, `/grazings/${encodeURIComponent(grazingId)}`),
          { method: "PATCH", body: { endDate: date } },
        )
      : await callAsUser(herdPath(herdId, "/grazings"), {
          method: "POST",
          body: { parcelId, startDate: date },
        });
  if (!result.ok) {
    const state = toFormState(result.error);
    const { startDate, endDate, ...others } = state.fieldErrors;
    const refused = startDate ?? endDate;
    return {
      ...state,
      fieldErrors: refused ? { ...others, date: refused } : others,
    };
  }
  return open(`/elevage/troupeaux/${herdId}`);
}

/** These return the code of the error, if there is one. */
export async function removeBuilding(id: string) {
  return remove(buildingPath(id), "/elevage");
}

export async function removeHerd(id: string) {
  return remove(herdPath(id), "/elevage");
}

export async function removeAnimal(herdId: string, id: string) {
  return remove(
    herdPath(herdId, `/animals/${encodeURIComponent(id)}`),
    `/elevage/troupeaux/${herdId}`,
  );
}

export async function removeMovement(herdId: string, id: string) {
  return remove(herdPath(herdId, `/movements/${encodeURIComponent(id)}`));
}

export async function removeGrazing(herdId: string, id: string) {
  return remove(herdPath(herdId, `/grazings/${encodeURIComponent(id)}`));
}

async function remove(path: string, next?: string) {
  const result = await callAsUser(path, { method: "DELETE" });
  if (!result.ok) return result.error.code;
  if (next) open(next);
  revalidatePath("/", "layout");
}

function open(path: string): never {
  // The layout holds the buildings and the herds of the map.
  revalidatePath("/", "layout");
  redirect(path);
}
