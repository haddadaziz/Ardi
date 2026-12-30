import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Harvests");
  return { title: t("title") };
}

export default function HarvestsLayout({ children }: LayoutProps<"/recoltes">) {
  return children;
}
