import "server-only";

export type ServiceState = "up" | "down" | "unknown";
export type ApiStatus = { api: ServiceState; database: ServiceState };

const apiUrl = process.env.API_URL ?? "http://localhost:3001";

export async function getApiStatus(): Promise<ApiStatus> {
  try {
    const response = await fetch(`${apiUrl}/api/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) return { api: "up", database: "up" };

    const { code } = (await response.json()) as { code?: string };
    return {
      api: "up",
      database: code === "DATABASE_UNAVAILABLE" ? "down" : "unknown",
    };
  } catch {
    return { api: "down", database: "unknown" };
  }
}
