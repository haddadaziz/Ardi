"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { StockItemDetail } from "@/lib/api";
import { todayInMorocco } from "@/lib/days";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser } from "@/lib/session";

const itemPath = (id: string, rest = "") =>
  `/stock/items/${encodeURIComponent(id)}${rest}`;

const read = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim() || undefined;

/** An empty number must be refused, not read as zero. */
const readNumber = (form: FormData, name: string) => {
  const text = read(form, name);
  return text === undefined ? undefined : Number(text);
};

export async function saveStockItem(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const id = read(form, "id");
  const quantity = readNumber(form, "quantity");
  const identity = {
    name: form.get("name"),
    category: form.get("category"),
    lowStockThreshold: readNumber(form, "lowStockThreshold"),
  };
  const result = await callAsUser<StockItemDetail>(
    id ? itemPath(id) : "/stock/items",
    {
      method: id ? "PATCH" : "POST",
      body: id
        ? identity
        : {
            ...identity,
            unit: form.get("unit"),
            // Not in stock yet: its first movement will be a purchase.
            ...(quantity && {
              entry: {
                quantity,
                unitCost: readNumber(form, "unitCost"),
                date: todayInMorocco(),
              },
            }),
          },
    },
  );
  if (!result.ok) return toFormState(result.error);
  return open(`/stocks/${result.data.id}`);
}

export async function recordStockMovement(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const itemId = String(form.get("itemId"));
  const result = await callAsUser(itemPath(itemId, "/movements"), {
    method: "POST",
    body: {
      reason: form.get("reason"),
      date: form.get("date"),
      quantity: readNumber(form, "quantity"),
      unitCost: readNumber(form, "unitCost"),
      notes: read(form, "notes"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/stocks/${itemId}`);
}

/** Manure, collected from a herd. */
export async function collectManure(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const herdId = encodeURIComponent(String(form.get("herdId")));
  const result = await callAsUser<StockItemDetail>(`/herds/${herdId}/manure`, {
    method: "POST",
    body: {
      itemId: read(form, "itemId"),
      newItemName: read(form, "name"),
      date: form.get("date"),
      quantity: readNumber(form, "quantity"),
      unitCost: readNumber(form, "unitCost"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  return open(`/stocks/${result.data.id}`);
}

/** These return the code of the error, if there is one. */
export async function undoStockMovement(itemId: string, id: string) {
  return send(
    "DELETE",
    itemPath(itemId, `/movements/${encodeURIComponent(id)}`),
  );
}

export async function removeStockItem(id: string) {
  return send("DELETE", itemPath(id), "/stocks");
}

export async function archiveStockItem(id: string) {
  return send("POST", itemPath(id, "/archive"), "/stocks");
}

export async function restoreStockItem(id: string) {
  return send("POST", itemPath(id, "/restore"));
}

async function send(method: "POST" | "DELETE", path: string, next?: string) {
  const result = await callAsUser(path, { method });
  if (!result.ok) return result.error.code;
  if (next) open(next);
  revalidatePath("/", "layout");
}

function open(path: string): never {
  // The layout holds the list of the items, and the alert of the menu.
  revalidatePath("/", "layout");
  redirect(path);
}
