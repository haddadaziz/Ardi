import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { ForgotForm } from "@/components/auth/forgot-form";
import { MessagePage } from "@/components/auth/message-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Forgot");
  return { title: t("title") };
}

export default async function ForgotPasswordPage() {
  const t = await getTranslations("Forgot");
  return (
    <MessagePage
      title={t("title")}
      subtitle={t("subtitle")}
      footer={
        <Link
          href="/connexion"
          className="self-start font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("back")}
        </Link>
      }
    >
      <ForgotForm />
    </MessagePage>
  );
}
