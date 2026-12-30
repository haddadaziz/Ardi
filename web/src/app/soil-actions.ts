"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

/** Adds the results of a laboratory, or corrects them when the form has their id. */
export async function saveSoilAnalysis(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parcelId = String(form.get("parcelId"));
  const analysisId = form.get("analysisId");
  // An empty field must be refused, not read as zero.
  const read = (name: string) => {
    const text = String(form.get(name) ?? "").trim();
    return text === "" ? undefined : Number(text);
  };
  const result = await callAsUser(
    soilPath(parcelId, analysisId ? String(analysisId) : undefined),
    {
      method: analysisId ? "PUT" : "POST",
      body: {
        analysisDate: form.get("analysisDate"),
        ph: read("ph"),
        nitrogenN: read("nitrogenN"),
        phosphorusP: read("phosphorusP"),
        potassiumK: read("potassiumK"),
        organicMatter: read("organicMatter"),
        salinityEC: read("salinityEC"),
        salinityMethod: form.get("salinityMethod"),
      },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return openSoil(parcelId);
}

/** Returns the code of the error, if there is one. */
export async function removeSoilAnalysis(parcelId: string, analysisId: string) {
  const result = await callAsUser(soilPath(parcelId, analysisId), {
    method: "DELETE",
  });
  if (!result.ok) return result.error.code;
  openSoil(parcelId);
}

function openSoil(parcelId: string): never {
  // The layout holds the parcels of the map, with the state of their soil.
  revalidatePath("/", "layout");
  redirect(`/parcelles/${encodeURIComponent(parcelId)}/sol`);
}

const soilPath = (parcelId: string, analysisId?: string) =>
  `/parcels/${encodeURIComponent(parcelId)}/soil-analyses${analysisId ? `/${encodeURIComponent(analysisId)}` : ""}`;
