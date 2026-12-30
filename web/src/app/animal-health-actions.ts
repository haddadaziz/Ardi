"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AnimalDisease } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const diseasePath = (herdId: string, id?: string) =>
  `/herds/${encodeURIComponent(herdId)}/diseases${id ? `/${encodeURIComponent(id)}` : ""}`;

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

export async function saveDisease(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const id = read(form, "id");
  const result = await callAsUser(diseasePath(herdId, id), {
    method: id ? "PUT" : "POST",
    body: {
      animalId: read(form, "animalId"),
      name: form.get("name"),
      severity: form.get("severity"),
      observedOn: form.get("observedOn"),
      resolvedOn: read(form, "resolvedOn"),
      notes: read(form, "notes"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(herdId);
}

/** These return the code of the error, if there is one. */
export async function resolveDisease(herdId: string, disease: AnimalDisease) {
  const { name, severity, observedOn, notes } = disease;
  const result = await callAsUser(diseasePath(herdId, disease.id), {
    method: "PUT",
    body: { name, severity, observedOn, notes, resolvedOn: todayInMorocco() },
  });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

export async function removeDisease(herdId: string, id: string) {
  const result = await callAsUser(diseasePath(herdId, id), {
    method: "DELETE",
  });
  if (!result.ok) return result.error.code;
  open(herdId);
}

function open(herdId: string): never {
  // The layout holds the health of every herd.
  revalidatePath("/", "layout");
  redirect(`/elevage/troupeaux/${encodeURIComponent(herdId)}/sante`);
}
