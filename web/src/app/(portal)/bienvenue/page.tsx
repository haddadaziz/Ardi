import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AccountMenu } from "@/components/account-menu";
import { AutoRefresh } from "@/components/auto-refresh";
import { DefaultCaption } from "@/components/default-caption";
import { FarmEditor } from "@/components/farm/farm-editor";
import { PageHeading } from "@/components/page-heading";
import { PortalView } from "@/components/portal-view";
import { ReceivedInvitations } from "@/components/team/received-invitations";
import type { ReceivedInvitation } from "@/lib/api";
import { readAsUser, requireUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Welcome");
  return { title: t("title") };
}

/** First step of an account without a farm: a manager creates it, a technician joins one. */
export default async function WelcomePage() {
  const user = await requireUser();
  if (user.farmId) redirect("/");

  if (user.role === "MANAGER") return <FarmEditor user={user} />;

  if (user.role === "TECHNICIAN") {
    const invitations = await readAsUser<ReceivedInvitation[]>(
      "/invitations/received",
    );
    return (
      <>
        <ReceivedInvitations user={user} invitations={invitations} />
        <AutoRefresh />
      </>
    );
  }

  const t = await getTranslations("Welcome");
  return (
    <PortalView caption={<DefaultCaption />} corner={<AccountMenu user={user} />}>
      <div className="animate-rise lg:my-auto">
        <PageHeading title={t("title")} subtitle={t("admin")} />
      </div>
    </PortalView>
  );
}
