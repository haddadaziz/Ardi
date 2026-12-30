/** Runs once when the server starts: a missing setting must not wait for the first visitor. */
export function register() {
  if (process.env.NODE_ENV !== "production") return;
  if (!URL.canParse(process.env.API_URL ?? "")) {
    throw new Error("API_URL is missing or invalid: the website cannot reach the API");
  }
  // Printed on the labels: a wrong address cannot be corrected on the paper.
  if (!URL.canParse(process.env.SITE_URL ?? "")) {
    throw new Error("SITE_URL is missing or invalid: the QR codes need the address of the website");
  }
}
