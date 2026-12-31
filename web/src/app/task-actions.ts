"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type {
  Animal,
  HerdDetail,
  ParcelSoil,
  SoilAdvice,
  Task,
} from "@/lib/api";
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
    durationDays: readNumber(form, "durationDays"),
    dosage: read(form, "dosage"),
    withdrawal: form.has("meatDays")
      ? {
          meatDays: readNumber(form, "meatDays"),
          milkDays: readNumber(form, "milkDays"),
          eggDays: readNumber(form, "eggDays"),
        }
      : undefined,
    animalIds:
      form.get("treated") === "SOME" ? form.getAll("animalIds") : undefined,
    notes: read(form, "notes"),
  };
}

const readCompletion = (form: FormData) => ({
  completedOn: form.get("completedOn"),
  nextOn: read(form, "nextOn"),
});

export async function saveTask(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const [target, targetId] = String(form.get("target")).split(":");
  const isDone = form.get("when") === "DONE";
  const path = id ? taskPath(id) : isDone ? "/tasks/done" : "/tasks";
  const result = await callAsUser<Task>(path, {
    method: id ? "PUT" : "POST",
    body: {
      ...readWork(form),
      title: form.get("title"),
      type: form.get("type"),
      [target === "herd" ? "herdId" : "parcelId"]: targetId,
      assignedToId: form.get("assignedToId"),
      ...(isDone
        ? readCompletion(form)
        : { scheduledDate: form.get("scheduledDate") }),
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
    body: { ...readWork(form), ...readCompletion(form) },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/interventions/${id}`);
}

export async function priceLabor(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = String(form.get("id"));
  const result = await callAsUser(taskPath(id, "/labor-price"), {
    method: "PATCH",
    body: { unitCost: readNumber(form, "unitCost") },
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

/** The animals of a herd that can be cared for. Empty for a batch. */
export async function readActiveAnimals(herdId: string): Promise<Animal[]> {
  const result = await callAsUser<HerdDetail>(
    `/herds/${encodeURIComponent(herdId)}`,
  );
  return result.ok
    ? result.data.animals.filter(({ status }) => status === "ACTIVE")
    : [];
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
