import { type NextRequest, NextResponse } from "next/server";
import { callApi, type Tokens } from "@/lib/api";
import {
  accessCookie,
  refreshCookie,
  toSessionCookies,
} from "@/lib/session-cookies";

/**
 * Renews an expired access token before the page is rendered, because a page cannot
 * write cookies. Access is checked by the pages (requireUser) and by the API.
 */
export async function proxy(request: NextRequest) {
  const refreshToken = request.cookies.get(refreshCookie)?.value;
  if (!refreshToken || request.cookies.has(accessCookie)) {
    return NextResponse.next();
  }

  const result = await callApi<Tokens>("/auth/refresh", {
    method: "POST",
    body: { refreshToken },
  });

  if (!result.ok) {
    const response = NextResponse.next();
    // When the API is down, the session is kept for later.
    if (result.error.statusCode === 401) response.cookies.delete(refreshCookie);
    return response;
  }

  const isHttps = request.nextUrl.protocol === "https:";
  const sessionCookies = toSessionCookies(result.data, isHttps);
  // For the page about to be rendered, then for the browser.
  for (const { name, value } of sessionCookies) request.cookies.set(name, value);
  const response = NextResponse.next({ request: { headers: request.headers } });
  for (const cookie of sessionCookies) response.cookies.set(cookie);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icon.svg).*)"],
};
