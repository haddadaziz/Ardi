import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { MessagePage } from "@/components/auth/message-page";
import { ResetForm } from "@/components/auth/reset-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Reset");
  return { title: t("title") };
}

/** Opened from the e-mail, whether the person is logged in or not. */
export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/nouveau-mot-de-passe">) {
  const { jeton } = await searchParams;
  if (typeof jeton !== "string") redirect("/mot-de-passe-oublie");
  const t = await getTranslations("Reset");
  return (
    <MessagePage title={t("title")} subtitle={t("subtitle")}>
      <ResetForm token={jeton} />
    </MessagePage>
  );
}
