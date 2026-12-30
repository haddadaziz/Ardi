import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { callApi, type Tokens, type User } from "./api";
import { accessCookie, refreshCookie, toSessionCookies } from "./session-cookies";

/** The logged-in user, or null. Read once per request, even if several components ask. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  const accessToken = (await cookies()).get(accessCookie)?.value;
  if (!accessToken) return null;

  const result = await callApi<User>("/auth/me", { accessToken });
  if (result.ok) return result.data;
  if (result.error.statusCode === 401) return null;
  throw new Error(`Profile unavailable: ${result.error.code}`);
});

/** For every page that needs a login. */
export async function requireUser(): Promise<User> {
  return (await getCurrentUser()) ?? redirect("/connexion");
}

export async function openSession(tokens: Tokens) {
  const cookieStore = await cookies();
  const isHttps = (await headers()).get("x-forwarded-proto") === "https";
  for (const cookie of toSessionCookies(tokens, isHttps)) {
    cookieStore.set(cookie);
  }
}

export async function closeSession() {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(refreshCookie)?.value;
  if (refreshToken) {
    await callApi("/auth/logout", { method: "POST", body: { refreshToken } });
  }
  cookieStore.delete(accessCookie);
  cookieStore.delete(refreshCookie);
}
