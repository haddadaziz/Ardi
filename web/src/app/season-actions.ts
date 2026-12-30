"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

/** Ends the crop in place, then starts the next one or leaves the parcel at rest. */
export async function startNextSeason(_: FormState, form: FormData) {
  const crop = form.get("crop");
  return save(form, "POST", "next-season", {
    endDate: form.get("endDate") ?? undefined,
    crop:
      crop === "REST"
        ? null
        : { code: crop, sowingDate: form.get("sowingDate") },
  });
}

/** Adds a past season, or corrects it when the form has its id. */
export async function savePastSeason(_: FormState, form: FormData) {
  const seasonId = form.get("seasonId");
  return save(
    form,
    seasonId ? "PUT" : "POST",
    seasonId ? seasonPath(String(seasonId)) : "seasons",
    {
      code: form.get("crop"),
      sowingDate: form.get("sowingDate"),
      endDate: form.get("endDate"),
    },
  );
}

/** Returns the code of the error, if there is one. */
export async function removePastSeason(parcelId: string, seasonId: string) {
  const result = await callAsUser(
    `${parcelPath(parcelId)}/${seasonPath(seasonId)}`,
    { method: "DELETE" },
  );
  if (!result.ok) return result.error.code;
  openRotation(parcelId);
}

async function save(
  form: FormData,
  method: string,
  path: string,
  body: object,
): Promise<FormState> {
  const parcelId = String(form.get("parcelId"));
  const result = await callAsUser(`${parcelPath(parcelId)}/${path}`, {
    method,
    body,
  });
  if (!result.ok) return toFormState(result.error);
  return openRotation(parcelId);
}

function openRotation(parcelId: string): never {
  // The layout holds the parcels of the map, with their history.
  revalidatePath("/", "layout");
  redirect(`/parcelles/${encodeURIComponent(parcelId)}/rotation`);
}

const parcelPath = (id: string) => `/parcels/${encodeURIComponent(id)}`;
const seasonPath = (id: string) => `seasons/${encodeURIComponent(id)}`;
