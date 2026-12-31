"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { callApi, type Tokens } from "@/lib/api";
import { type FormState, toFormState } from "@/lib/form-state";
import { callAsUser, closeSession, openSession } from "@/lib/session";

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

export async function renameUser(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callAsUser("/auth/me", {
    method: "PATCH",
    body: { fullName: form.get("fullName") },
  });
  if (!result.ok) return toFormState(result.error);
  revalidatePath("/", "layout");
  return done();
}

export async function changePassword(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const result = await callAsUser<Tokens>("/auth/change-password", {
    method: "POST",
    body: {
      currentPassword: form.get("currentPassword"),
      password: form.get("password"),
    },
  });
  if (!result.ok) return toFormState(result.error);
  // The one this browser had has ended, like those of the other devices.
  await openSession(result.data);
  return done();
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
