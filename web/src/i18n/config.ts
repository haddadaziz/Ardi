export const locales = ["fr", "ar"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "fr";
export const localeCookie = "locale";

const directions: Record<Locale, "ltr" | "rtl"> = { fr: "ltr", ar: "rtl" };

export function getDirection(locale: Locale) {
  return directions[locale];
}

export function toLocale(value: string | undefined): Locale {
  return locales.find((locale) => locale === value) ?? defaultLocale;
}
