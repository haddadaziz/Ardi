import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth/auth-page";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth.login");
  return { title: t("title") };
}

export default async function LoginPage({
  searchParams,
}: PageProps<"/connexion">) {
  if (await getCurrentUser()) redirect("/");
  const t = await getTranslations("Reset");
  const isChanged = (await searchParams)["mot-de-passe"] === "change";
  return <AuthPage mode="login" notice={isChanged ? t("done") : undefined} />;
}
