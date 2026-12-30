import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { PageHeading } from "@/components/page-heading";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth.register");
  return { title: t("title") };
}

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/");
  const t = await getTranslations("Auth.register");

  return (
    <div className="animate-rise">
      <PageHeading title={t("title")} subtitle={t("subtitle")} />
      <AuthForm mode="register" />
    </div>
  );
}
