"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { callApi } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser, closeSession } from "@/lib/session";

const done = (): FormState => ({
  fieldErrors: {},
  successId: crypto.randomUUID(),
});

export async function askNewPassword(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callApi("/auth/forgot-password", {
    method: "POST",
    body: { email: form.get("email") },
  });
  return result.ok ? done() : toFormState(result.error);
}

export async function resetPassword(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callApi("/auth/reset-password", {
    method: "POST",
    body: { token: form.get("token"), password: form.get("password") },
  });
  if (!result.ok) return toFormState(result.error);
  // The session of this browser has ended too.
  await closeSession();
  redirect("/connexion?mot-de-passe=change");
}

export async function verifyEmail(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callApi("/auth/verify-email", {
    method: "POST",
    body: { token: form.get("token") },
  });
  return result.ok ? done() : toFormState(result.error);
}

/** Returns the code of the error, if there is one. */
export async function sendVerification() {
  const result = await callAsUser("/auth/verify-email/send", {
    method: "POST",
  });
  // Already confirmed on another device: the page shows it.
  refresh();
  return result.ok ? undefined : result.error.code;
}
