import type { Tokens } from "./api";

export const accessCookie = "ardi_access";
export const refreshCookie = "ardi_refresh";

/** Renewed a little early, so that a token never expires on its way to the API. */
const EXPIRY_MARGIN = 30_000;

/** Cookies that scripts of the page cannot read. */
export function toSessionCookies(tokens: Tokens, isHttps: boolean) {
  const options = {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps,
    path: "/",
  } as const;

  return [
    {
      ...options,
      name: accessCookie,
      value: tokens.accessToken,
      expires: new Date(Date.parse(tokens.accessTokenExpiresAt) - EXPIRY_MARGIN),
    },
    {
      ...options,
      name: refreshCookie,
      value: tokens.refreshToken,
      expires: new Date(tokens.refreshTokenExpiresAt),
    },
  ];
}
