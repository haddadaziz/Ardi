import { useTranslations } from "next-intl";
import { AccountMenu } from "@/components/account-menu";
import { DefaultCaption } from "@/components/default-caption";
import { PageHeading } from "@/components/page-heading";
import { PortalView } from "@/components/portal-view";
import type { User } from "@/lib/api";
import { ResendLink } from "./resend-link";

/** What a technician sees before the invitations. The page follows by itself. */
export function AddressToVerify({ user }: { user: User }) {
  const t = useTranslations("Verify");
  return (
    <PortalView caption={<DefaultCaption />} corner={<AccountMenu user={user} />}>
      <div className="animate-rise space-y-gap lg:my-auto">
        <PageHeading title={t("waitTitle")} subtitle={t("waitSubtitle")} />
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p className="text-lg font-semibold wrap-anywhere">{user.email}</p>
          <p className="mt-1 text-sm text-pretty text-muted">{t("waitHint")}</p>
        </div>
        <ResendLink />
      </div>
    </PortalView>
  );
}
