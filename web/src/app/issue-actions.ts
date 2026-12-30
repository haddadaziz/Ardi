"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { CropIssue } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const issuePath = (parcelId: string, id?: string) =>
  `/parcels/${encodeURIComponent(parcelId)}/issues${id ? `/${encodeURIComponent(id)}` : ""}`;

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

export async function saveIssue(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parcelId = String(form.get("parcelId"));
  const id = read(form, "id");
  const result = await callAsUser(issuePath(parcelId, id), {
    method: id ? "PUT" : "POST",
    body: {
      kind: form.get("kind"),
      name: form.get("name"),
      severity: form.get("severity"),
      observedOn: form.get("observedOn"),
      resolvedOn: read(form, "resolvedOn"),
      notes: read(form, "notes"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(parcelId);
}

/** These return the code of the error, if there is one. */
export async function resolveIssue(parcelId: string, issue: CropIssue) {
  const { kind, name, severity, observedOn, notes } = issue;
  const result = await callAsUser(issuePath(parcelId, issue.id), {
    method: "PUT",
    body: {
      kind,
      name,
      severity,
      observedOn,
      notes,
      resolvedOn: todayInMorocco(),
    },
  });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

export async function removeIssue(parcelId: string, id: string) {
  const result = await callAsUser(issuePath(parcelId, id), {
    method: "DELETE",
  });
  if (!result.ok) return result.error.code;
  open(parcelId);
}

function open(parcelId: string): never {
  // The layout holds the parcels of the map, with their health.
  revalidatePath("/", "layout");
  redirect(`/parcelles/${encodeURIComponent(parcelId)}/sante`);
}
