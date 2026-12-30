"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Parcel, Position } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

export async function createParcel(_: FormState, form: FormData) {
  return saveParcel("POST", "/parcels", form);
}

export async function updateParcel(_: FormState, form: FormData) {
  return saveParcel("PATCH", parcelPath(String(form.get("id"))), form);
}

async function saveParcel(
  method: string,
  path: string,
  form: FormData,
): Promise<FormState> {
  const crop = form.get("crop");
  const result = await callAsUser<Parcel>(path, {
    method,
    body: {
      name: form.get("name"),
      polygon: toPolygon(form.get("corners")),
      soilType: form.get("soilType"),
      irrigationSystem: form.get("irrigationSystem"),
      crop: crop ? { code: crop, sowingDate: form.get("sowingDate") } : null,
    },
  });
  if (!result.ok) return toFormState(result.error);
  // The layout holds the parcels of the map.
  revalidatePath("/", "layout");
  redirect(`/parcelles/${result.data.id}`);
}

/** These return the code of the error, if there is one. */
export async function archiveParcel(id: string) {
  const result = await callAsUser(`${parcelPath(id)}/archive`, {
    method: "POST",
  });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
  redirect("/");
}

export async function restoreParcel(id: string) {
  const result = await callAsUser(`${parcelPath(id)}/restore`, {
    method: "POST",
  });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

const parcelPath = (id: string) => `/parcels/${encodeURIComponent(id)}`;

/** Closes the outline. The API checks everything else. */
function toPolygon(corners: FormDataEntryValue | null) {
  try {
    const positions = JSON.parse(String(corners)) as Position[];
    return { type: "Polygon", coordinates: [[...positions, positions[0]]] };
  } catch {
    return null;
  }
}
