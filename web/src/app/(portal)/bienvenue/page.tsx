import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AddressToVerify } from "@/components/auth/address-to-verify";
import { AutoRefresh } from "@/components/auto-refresh";
import { FarmEditor } from "@/components/farm/farm-editor";
import { ReceivedInvitations } from "@/components/team/received-invitations";
import type { ReceivedInvitation } from "@/lib/api";
import { homeOf, readAsUser, requireUser } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Welcome");
  return { title: t("title") };
}

/** First step of an account without a farm: a manager creates it, a technician joins one. */
export default async function WelcomePage() {
  const user = await requireUser();
  if (user.farmId) redirect("/");

  if (user.role === "ADMIN") redirect(homeOf(user));
  if (user.role === "MANAGER") return <FarmEditor user={user} />;

  // The invitations are for whoever reads this address.
  if (!user.isEmailVerified) {
    return (
      <>
        <AddressToVerify user={user} />
        <AutoRefresh />
      </>
    );
  }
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
