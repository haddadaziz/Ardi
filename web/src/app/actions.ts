"use server";

import { redirect } from "next/navigation";
import { type ApiError, callApi, type Tokens } from "@/lib/api";
import { closeSession, openSession } from "@/lib/session";

/** What a refused form shows: the fields to correct, or a general error. */
export type FormState = { invalidFields: string[]; errorCode?: string };

export async function login(_: FormState, form: FormData): Promise<FormState> {
  return authenticate("/auth/login", {
    email: form.get("email"),
    password: form.get("password"),
  });
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  return authenticate("/auth/register", {
    fullName: form.get("fullName"),
    email: form.get("email"),
    password: form.get("password"),
    role: form.get("role"),
  });
}

export async function logout() {
  await closeSession();
  redirect("/connexion");
}

async function authenticate(path: string, body: object): Promise<FormState> {
  const result = await callApi<Tokens>(path, { method: "POST", body });
  if (!result.ok) return toFormState(result.error);
  await openSession(result.data);
  redirect("/");
}

function toFormState({ code, fields }: ApiError): FormState {
  return fields
    ? { invalidFields: fields.map(({ field }) => field) }
    : { invalidFields: [], errorCode: code };
}
