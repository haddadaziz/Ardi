"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ParcelSoil, SoilAdvice, Task } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const taskPath = (id: string, rest = "") =>
  `/tasks/${encodeURIComponent(id)}${rest}`;

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

/** An empty number must be refused, not read as zero. */
const readNumber = (form: FormData, name: string) => {
  const text = read(form, name);
  return text === undefined ? undefined : Number(text);
};

/** What both forms ask: the inputs, the labor, and what the type of work needs. */
function readWork(form: FormData) {
  const laborQuantity = readNumber(form, "laborQuantity");
  return {
    // Each line of the form has its own number: "item-3" and "quantity-3".
    inputs: [...form.keys()]
      .filter((name) => name.startsWith("item-"))
      .map((name) => ({
        itemId: form.get(name),
        quantity: readNumber(form, name.replace("item", "quantity")),
      })),
    labor:
      laborQuantity === undefined
        ? null
        : {
            quantity: laborQuantity,
            unit: form.get("laborUnit"),
            unitCost: readNumber(form, "laborPrice"),
          },
    waterVolumeM3: readNumber(form, "waterVolumeM3"),
    darDays: readNumber(form, "darDays"),
    notes: read(form, "notes"),
  };
}

export async function saveTask(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const [target, targetId] = String(form.get("target")).split(":");
  const result = await callAsUser<Task>(id ? taskPath(id) : "/tasks", {
    method: id ? "PUT" : "POST",
    body: {
      ...readWork(form),
      title: form.get("title"),
      type: form.get("type"),
      [target === "herd" ? "herdId" : "parcelId"]: targetId,
      assignedToId: form.get("assignedToId"),
      scheduledDate: form.get("scheduledDate"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/interventions/${result.data.id}`);
}

export async function completeTask(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = String(form.get("id"));
  const result = await callAsUser(taskPath(id, "/complete"), {
    method: "POST",
    body: { ...readWork(form), completedOn: form.get("completedOn") },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/interventions/${id}`);
}

/** These return the code of the error, if there is one. */
export async function moveTask(
  id: string,
  step: "start" | "cancel" | "reopen",
) {
  const result = await callAsUser(taskPath(id, `/${step}`), { method: "POST" });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

export async function removeTask(id: string) {
  const result = await callAsUser(taskPath(id), { method: "DELETE" });
  if (!result.ok) return result.error.code;
  open("/interventions");
}

/** What the latest soil analysis advises for the crop in place. */
export async function readSoilAdvice(parcelId: string): Promise<SoilAdvice[]> {
  const result = await callAsUser<ParcelSoil>(
    `/parcels/${encodeURIComponent(parcelId)}/soil-analyses`,
  );
  return result.ok ? (result.data.analyses.at(0)?.advice ?? []) : [];
}

function open(path: string): never {
  // The layout holds the tasks to do, the stock, and the alerts of the menu.
  revalidatePath("/", "layout");
  redirect(path);
}
