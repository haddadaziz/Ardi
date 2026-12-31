import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AccountForms } from "@/components/auth/account-forms";
import { MessagePage } from "@/components/auth/message-page";
import { homeOf, requireUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("AccountForm");
  return { title: t("title") };
}

export default async function AccountPage() {
  const user = await requireUser();
  const t = await getTranslations("AccountForm");
  return (
    <MessagePage
      title={t("title")}
      subtitle={t("subtitle")}
      footer={
        <Link
          href={user.farmId ? "/" : homeOf(user)}
          className="inline-flex min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("back")}
        </Link>
      }
    >
      <AccountForms user={user} />
    </MessagePage>
  );
}
