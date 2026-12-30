import "server-only";
import { cache } from "react";
import { encode } from "uqr";
import { callApi, type PublicLot } from "./api";

/**
 * Address of the website for the buyers. It is printed on the labels, so it does not
 * follow the address that the farmer uses. See SITE_URL in the README.
 */
const siteUrl = () => process.env.SITE_URL?.trim() || "http://localhost:3000";

export type QrCode = {
  url: string;
  /** Squares on a side, with the white border that a phone needs. */
  size: number;
  /** The dark squares, as an SVG path. */
  path: string;
  /** Such an address only opens on this computer. */
  isLocal: boolean;
};

export function toQrCode(lotCode: string): QrCode {
  const url = new URL(`/lot/${lotCode}`, siteUrl());
  // Level M is still read with 15 % of the label dirty or torn.
  const { data, size } = encode(url.href, { ecc: "M", border: 4 });
  const path = data
    .flatMap((row, y) =>
      row.flatMap((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : [])),
    )
    .join("");
  const isLocal = ["localhost", "127.0.0.1"].includes(url.hostname);
  return { url: url.href, size, path, isLocal };
}

/** Read without a session, once per request. Null when no lot has this code. */
export const readPublicLot = cache(async (code: string) => {
  const result = await callApi<PublicLot>(
    `/public/lots/${encodeURIComponent(code)}`,
  );
  if (result.ok) return result.data;
  if ([400, 404].includes(result.error.statusCode)) return null;
  throw new Error(`Public lot unavailable: ${result.error.code}`);
});
