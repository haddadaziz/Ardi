"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AnimalLot, HarvestLot } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const lotPath = (id: string) => `/harvests/${encodeURIComponent(id)}`;

const animalLotPath = (id: string) => `/animal-lots/${encodeURIComponent(id)}`;

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

/** An empty number must be refused, not read as zero. */
const readNumber = (form: FormData, name: string) => {
  const text = read(form, name);
  return text === undefined ? undefined : Number(text);
};

export async function saveLot(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const parcelId = encodeURIComponent(String(form.get("parcelId")));
  const result = await callAsUser<HarvestLot>(
    id ? lotPath(id) : `/parcels/${parcelId}/harvests`,
    {
      method: id ? "PUT" : "POST",
      body: {
        harvestDate: form.get("harvestDate"),
        quantityKg: readNumber(form, "quantityKg"),
        qualityGrade: form.get("qualityGrade"),
        estimatedPricePerKg: readNumber(form, "estimatedPricePerKg"),
        actualPricePerKg: readNumber(form, "actualPricePerKg"),
      },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(`/recoltes/${result.data.id}`);
}

/** Keeps a part of a lot to feed the herds. */
export async function stockLot(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = String(form.get("id"));
  const result = await callAsUser(`${lotPath(id)}/stock`, {
    method: "POST",
    body: {
      itemId: read(form, "itemId"),
      newItemName: read(form, "name"),
      date: form.get("date"),
      quantityKg: readNumber(form, "quantityKg"),
      itemQuantity: readNumber(form, "itemQuantity"),
      costPerKg: readNumber(form, "costPerKg"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/recoltes/${id}`);
}

/** Eggs or milk. */
export async function saveAnimalLot(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const herdId = encodeURIComponent(String(form.get("herdId")));
  const result = await callAsUser<AnimalLot>(
    id ? animalLotPath(id) : `/herds/${herdId}/lots`,
    {
      method: id ? "PUT" : "POST",
      body: {
        firstDay: form.get("firstDay"),
        lastDay: form.get("lastDay"),
        quantity: readNumber(form, "quantity"),
        qualityGrade: form.get("qualityGrade"),
        estimatedPricePerUnit: readNumber(form, "estimatedPricePerUnit"),
        actualPricePerUnit: readNumber(form, "actualPricePerUnit"),
      },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(`/elevage/lots/${result.data.id}`);
}

/** These return the code of the error, if there is one. */
export async function removeLot(id: string) {
  const result = await callAsUser(lotPath(id), { method: "DELETE" });
  if (!result.ok) return result.error.code;
  open("/recoltes");
}

export async function removeAnimalLot(id: string) {
  const result = await callAsUser(animalLotPath(id), { method: "DELETE" });
  if (!result.ok) return result.error.code;
  open("/elevage/lots");
}

function open(path: string): never {
  revalidatePath("/", "layout");
  redirect(path);
}
