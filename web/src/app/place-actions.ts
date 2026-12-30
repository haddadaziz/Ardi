"use server";

import { isShortLink, type MapLink, readMapLink } from "@/lib/map-links";
import { requireUser } from "@/lib/session";

const MAX_REDIRECTIONS = 3;

/**
 * Follows a short link of Google Maps, which a browser is not allowed to do itself.
 * Only the short addresses are called: the page they lead to is read from its address.
 */
export async function openShortLink(link: string): Promise<MapLink | null> {
  await requireUser();
  try {
    let address = new URL(link);
    for (let i = 0; i < MAX_REDIRECTIONS && isShortLink(address); i++) {
      const response = await fetch(address, {
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(5_000),
      });
      await response.body?.cancel();
      const next = response.headers.get("location");
      if (!next) return null;
      address = new URL(next, address);
    }
    return isShortLink(address) ? null : readMapLink(address.href);
  } catch (error) {
    console.error("Short link unavailable", error);
    return null;
  }
}
