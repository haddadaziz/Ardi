import { type AbstractIntlMessages, IntlErrorCode } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import ar from "@/messages/ar.json";
import fr from "@/messages/fr.json";
import { type Locale, localeCookie, toLocale } from "./config";

const messages: Record<Locale, AbstractIntlMessages> = { fr, ar };

export default getRequestConfig(async () => {
  const locale = toLocale((await cookies()).get(localeCookie)?.value);

  return {
    locale,
    // A text that is not translated yet is shown in French.
    messages: withFallback(messages[locale], fr),
    timeZone: "Africa/Casablanca",
    onError(error) {
      if (error.code !== IntlErrorCode.MISSING_MESSAGE) console.error(error);
    },
  };
});

function withFallback(
  translated: AbstractIntlMessages,
  fallback: AbstractIntlMessages,
): AbstractIntlMessages {
  const merged = { ...fallback, ...translated };
  for (const [key, value] of Object.entries(fallback)) {
    const translation = translated[key];
    if (typeof value === "object" && typeof translation === "object") {
      merged[key] = withFallback(translation, value);
    }
  }
  return merged;
}
