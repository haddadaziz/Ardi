export type UserRole = "ADMIN" | "MANAGER" | "TECHNICIAN";

export type User = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  farmId: string | null;
  createdAt: string;
};

export type Tokens = {
  accessToken: string;
  accessTokenExpiresAt: string;
  refreshToken: string;
  refreshTokenExpiresAt: string;
};

export type ApiError = {
  statusCode: number;
  code: string;
  fields?: { field: string; rules: string[] }[];
};

type Result<T> = { ok: true; data: T } | { ok: false; error: ApiError };

type Options = { method?: string; body?: unknown; accessToken?: string };

const apiUrl = process.env.API_URL ?? "http://localhost:3001";

/** Calls the API from the server of the website: the browser never sees a token. */
export async function callApi<T>(
  path: string,
  { method = "GET", body, accessToken }: Options = {},
): Promise<Result<T>> {
  try {
    const response = await fetch(`${apiUrl}/api${path}`, {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    const data: unknown = text ? JSON.parse(text) : undefined;
    return response.ok
      ? { ok: true, data: data as T }
      : { ok: false, error: data as ApiError };
  } catch (error) {
    console.error(`${method} ${path} failed`, error);
    return { ok: false, error: { statusCode: 503, code: "API_UNREACHABLE" } };
  }
}
