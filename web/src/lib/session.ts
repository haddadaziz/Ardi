import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import {
  callApi,
  fetchApi,
  type Options,
  type Result,
  type Tokens,
  type User,
} from "./api";
import { accessCookie, refreshCookie, toSessionCookies } from "./session-cookies";

/** The logged-in user, or null. Read once per request, even if several components ask. */
export const getCurrentUser = cache(async (): Promise<User | null> => {
  if (!(await cookies()).has(accessCookie)) return null;

  const result = await callAsUser<User>("/auth/me");
  if (result.ok) return result.data;
  if (result.error.statusCode === 401) return null;
  throw new Error(`Profile unavailable: ${result.error.code}`);
});

/** For every page that needs a login. */
export async function requireUser(): Promise<User> {
  return (await getCurrentUser()) ?? redirect("/connexion");
}

/** For every page about the farm: the others first create one, or join one. */
export async function requireMember(): Promise<User> {
  const user = await requireUser();
  return user.farmId ? user : redirect(homeOf(user));
}

/** For the pages of the supervision. The API refuses the others too. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  return user.role === "ADMIN" ? user : redirect("/");
}

/** Where someone without a farm belongs. */
export const homeOf = ({ role }: User) =>
  role === "ADMIN" ? "/administration" : "/bienvenue";

/** Calls the API in the name of the logged-in user. */
export async function callAsUser<T>(
  path: string,
  options: Omit<Options, "accessToken"> = {},
): Promise<Result<T>> {
  const accessToken = (await cookies()).get(accessCookie)?.value;
  return callApi<T>(path, { ...options, accessToken });
}

/** A file of the API, such as a photo. */
export async function fetchAsUser(path: string): Promise<Response> {
  const accessToken = (await cookies()).get(accessCookie)?.value;
  return fetchApi(path, { accessToken });
}

/** Reads what a page cannot be shown without: a failure opens the error page. */
export async function readAsUser<T>(path: string): Promise<T> {
  const result = await callAsUser<T>(path);
  if (result.ok) return result.data;
  throw new Error(`${path} unavailable: ${result.error.code}`);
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
