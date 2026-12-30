"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { HarvestLot } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const lotPath = (id: string) => `/harvests/${encodeURIComponent(id)}`;

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

/** An empty number must be refused, not read as zero. */
const readNumber = (form: FormData, name: string) => {
  const text = read(form, name);
  return text === undefined ? undefined : Number(text);
};

export async function saveLot(_: FormState, form: FormData): Promise<FormState> {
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

/** Returns the code of the error, if there is one. */
export async function removeLot(id: string) {
  const result = await callAsUser(lotPath(id), { method: "DELETE" });
  if (!result.ok) return result.error.code;
  open("/recoltes");
}

function open(path: string): never {
  revalidatePath("/", "layout");
  redirect(path);
}
