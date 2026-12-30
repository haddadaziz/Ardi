import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthPage } from "@/components/auth/auth-page";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Auth.register");
  return { title: t("title") };
}

/** The link that a manager sends to a technician carries the invited address. */
export default async function RegisterPage({
  searchParams,
}: PageProps<"/inscription">) {
  if (await getCurrentUser()) redirect("/");
  const { email } = await searchParams;
  return (
    <AuthPage
      mode="register"
      invitedEmail={typeof email === "string" ? email : undefined}
    />
  );
}
