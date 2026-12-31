import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { DefaultCaption } from "@/components/default-caption";
import { VerifyForm } from "@/components/auth/verify-form";
import { PortalView } from "@/components/portal-view";
import { getCurrentUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Verify");
  return { title: t("title") };
}

/** Opened from the e-mail, often on another device than the one of the sign-up. */
export default async function VerifyEmailPage({
  searchParams,
}: PageProps<"/confirmer-adresse">) {
  const { jeton } = await searchParams;
  if (typeof jeton !== "string") redirect("/");
  const user = await getCurrentUser();
  return (
    <PortalView caption={<DefaultCaption />}>
      <div className="animate-rise lg:my-auto">
        <VerifyForm token={jeton} isVerified={user?.isEmailVerified ?? false} />
      </div>
    </PortalView>
  );
}
