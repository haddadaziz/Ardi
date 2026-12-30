"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Farm, Invitation } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { readOutline } from "@/lib/outline-form";
import { callAsUser } from "@/lib/session";

export async function createFarm(_: FormState, form: FormData) {
  return saveFarm("POST", "/farms", form, "/domaine");
}

export async function updateFarm(_: FormState, form: FormData) {
  return saveFarm("PATCH", "/farms/mine", form, "/equipe");
}

async function saveFarm(
  method: string,
  path: string,
  form: FormData,
  nextPage: string,
): Promise<FormState> {
  const result = await callAsUser<Farm>(path, {
    method,
    body: {
      name: form.get("name"),
      region: form.get("region"),
      type: form.get("type"),
      description: form.get("description") || null,
    },
  });
  // Already created from another tab: that farm is the one to show.
  if (!result.ok && result.error.code !== "FARM_ALREADY_CREATED") {
    return toFormState(result.error);
  }
  revalidatePath("/", "layout");
  redirect(nextPage);
}

export async function saveOutline(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callAsUser<Farm>("/farms/mine", {
    method: "PATCH",
    body: { outline: readOutline(form.get("corners")) },
  });
  if (!result.ok) return toFormState(result.error);
  // The layout holds the farm of the map.
  revalidatePath("/", "layout");
  redirect("/");
}

export async function inviteTechnician(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callAsUser<Invitation>("/invitations", {
    method: "POST",
    body: { email: form.get("email") },
  });
  if (!result.ok) return toFormState(result.error);
  refresh();
  return { fieldErrors: {}, successId: result.data.id };
}

/** These return the code of the error, if there is one. */
export async function cancelInvitation(id: string) {
  const result = await callAsUser(`/invitations/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  // Even refused: the technician may have answered in the meantime.
  refresh();
  return result.ok ? undefined : result.error.code;
}

export async function answerInvitation(
  id: string,
  answer: "accept" | "reject",
) {
  const result = await callAsUser(
    `/invitations/${encodeURIComponent(id)}/${answer}`,
    { method: "POST" },
  );
  if (result.ok && answer === "accept") redirect("/");
  refresh();
  return result.ok ? undefined : result.error.code;
}
