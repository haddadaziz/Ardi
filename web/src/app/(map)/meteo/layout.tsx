import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Weather");
  return { title: t("title") };
}

export default function WeatherLayout({ children }: LayoutProps<"/meteo">) {
  return children;
}
