"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { todayInMorocco } from "@/lib/days";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

type Page = "alimentation" | "reproduction" | "production" | "pesees";

const herdPath = (id: string, ...rest: string[]) =>
  ["/herds", ...[id, ...rest].map(encodeURIComponent)].join("/");

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

/** An empty number must be refused, not read as zero. */
const readNumber = (form: FormData, name: string) => {
  const text = read(form, name);
  return text === undefined ? undefined : Number(text);
};

/** The end of each name that starts with this: "item-3" gives "3". */
const keysOf = (form: FormData, start: string) =>
  [...form.keys()]
    .filter((name) => name.startsWith(start))
    .map((name) => name.slice(start.length));

/** Each line of the form has its own number: "item-3" and "quantity-3". */
const readLines = (form: FormData) =>
  keysOf(form, "item-").map((key) => ({
    itemId: form.get(`item-${key}`),
    quantity: readNumber(form, `quantity-${key}`),
  }));

/** One field for each animal. An empty one means that nothing was measured. */
const readAnimals = (form: FormData) =>
  keysOf(form, "animal-").flatMap((animalId) => {
    const value = readNumber(form, `animal-${animalId}`);
    return value === undefined ? [] : { animalId, value };
  });

const missing = (field: string): FormState => ({
  fieldErrors: { [field]: "invalid" },
});

export async function saveRation(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const result = await callAsUser(herdPath(herdId, "ration"), {
    method: "PUT",
    body: {
      lines: readLines(form).map(({ itemId, quantity }) => ({
        itemId,
        quantityPerDay: quantity,
      })),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(herdId, "alimentation");
}

/** The feed that is given out is a task already done: it leaves the stock. */
export async function distributeFeed(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const inputs = readLines(form);
  if (inputs.length === 0) return missing("inputs");
  const result = await callAsUser("/tasks/done", {
    method: "POST",
    body: {
      type: "FEEDING",
      title: form.get("title"),
      herdId,
      assignedToId: form.get("assignedToId"),
      completedOn: form.get("date"),
      durationDays: readNumber(form, "days"),
      notes: read(form, "notes"),
      inputs,
    },
  });
  if (!result.ok) {
    const state = toFormState(result.error);
    const { completedOn, durationDays, ...others } = state.fieldErrors;
    return {
      ...state,
      fieldErrors: {
        ...others,
        ...(completedOn && { date: completedOn }),
        ...(durationDays && { days: durationDays }),
      },
    };
  }
  return open(herdId, "alimentation");
}

export async function addBreeding(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const result = await callAsUser(herdPath(herdId, "breedings"), {
    method: "POST",
    body: {
      animalId: read(form, "animalId"),
      females: readNumber(form, "females"),
      type: form.get("type"),
      date: form.get("date"),
      sire: read(form, "sire"),
      notes: read(form, "notes"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(herdId, "reproduction");
}

export async function recordBirth(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const isBatch = form.has("quantity");
  const result = await callAsUser(
    herdPath(herdId, "breedings", String(form.get("id")), "births"),
    {
      method: "POST",
      body: {
        date: form.get("date"),
        ...(isBatch
          ? {
              quantity: readNumber(form, "quantity"),
              isOver: form.has("isOver"),
            }
          : {
              young: keysOf(form, "tag-").map((key) => ({
                tagNumber: read(form, `tag-${key}`),
                name: read(form, `name-${key}`),
                sex: form.get(`sex-${key}`),
              })),
            }),
      },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(herdId, "reproduction");
}

/** Everything that the herd gave on a day. */
export async function saveProduction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const isByAnimal = form.get("measure") === "ANIMALS";
  const animals = readAnimals(form);
  if (isByAnimal && animals.length === 0) return missing("animals");
  const result = await callAsUser(
    herdPath(herdId, "productions", String(form.get("date"))),
    {
      method: "PUT",
      body: isByAnimal
        ? {
            animals: animals.map(({ animalId, value }) => ({
              animalId,
              quantity: value,
            })),
          }
        : {
            quantity: readNumber(form, "quantity"),
            animalCount: readNumber(form, "animalCount"),
            brokenEggs: readNumber(form, "brokenEggs"),
          },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(herdId, "production");
}

export async function recordWeighing(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = String(form.get("herdId"));
  const isBatch = form.has("weightKg");
  const animals = readAnimals(form);
  if (!isBatch && animals.length === 0) return missing("animals");
  const result = await callAsUser(herdPath(herdId, "weighings"), {
    method: "POST",
    body: {
      date: form.get("date"),
      ...(isBatch
        ? {
            weightKg: readNumber(form, "weightKg"),
            animalCount: readNumber(form, "animalCount"),
          }
        : {
            animals: animals.map(({ animalId, value }) => ({
              animalId,
              weightKg: value,
            })),
          }),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(herdId, "pesees", read(form, "back"));
}

/** These return the code of the error, if there is one. */
export async function failBreeding(herdId: string, id: string) {
  return change(herdPath(herdId, "breedings", id, "failure"), "POST", {
    date: todayInMorocco(),
  });
}

export async function reopenBreeding(herdId: string, id: string) {
  return change(herdPath(herdId, "breedings", id, "reopen"), "POST");
}

export async function removeBreeding(herdId: string, id: string) {
  return change(herdPath(herdId, "breedings", id), "DELETE");
}

export async function removeProduction(herdId: string, date: string) {
  return (
    (await change(herdPath(herdId, "productions", date), "DELETE")) ??
    open(herdId, "production")
  );
}

export async function removeWeighing(herdId: string, id: string) {
  return change(herdPath(herdId, "weighings", id), "DELETE");
}

async function change(path: string, method: "POST" | "DELETE", body?: object) {
  const result = await callAsUser(path, { method, body });
  if (!result.ok) return result.error.code;
  revalidatePath("/", "layout");
}

function open(herdId: string, page: Page, animalId?: string): never {
  // The layout holds the stock, the herds and the alerts of the menu.
  revalidatePath("/", "layout");
  const query = animalId ? `?animal=${encodeURIComponent(animalId)}` : "";
  redirect(`/elevage/troupeaux/${encodeURIComponent(herdId)}/${page}${query}`);
}
