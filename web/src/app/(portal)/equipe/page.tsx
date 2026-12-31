import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AccountMenu } from "@/components/account-menu";
import { AutoRefresh } from "@/components/auto-refresh";
import { MainNav } from "@/components/main-nav";
import { Caption, PortalView } from "@/components/portal-view";
import { TeamPanel } from "@/components/team/team-panel";
import type { Farm, Invitation, Member, StockItem, Task } from "@/lib/api";
import { readAsUser, requireMember } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Team");
  return { title: t("title") };
}

/** The farm and its team. */
export default async function TeamPage() {
  const user = await requireMember();
  const isManager = user.role === "MANAGER";
  const [farm, members, invitations, stock, tasks] = await Promise.all([
    readAsUser<Farm>("/farms/mine"),
    readAsUser<Member[]>("/farms/mine/members"),
    isManager ? readAsUser<Invitation[]>("/invitations") : [],
    readAsUser<StockItem[]>("/stock/items"),
    readAsUser<Task[]>("/tasks"),
  ]);
  const t = await getTranslations("Farm");
  const tRegions = await getTranslations("Regions");

  return (
    <PortalView
      scene={<MainNav user={user} tasks={tasks} stock={stock} />}
      showCaptionOnPhone
      caption={
        <Caption
          title={farm.name}
          subtitle={`${t(`kinds.${farm.type}`)} · ${tRegions(farm.region)}`}
        >
          {farm.description && (
            <p className="mt-1 text-pretty wrap-anywhere max-lg:hidden">
              {farm.description}
            </p>
          )}
          {farm.nationalId && (
            <p className="text-muted wrap-anywhere">
              {t("numbered", { number: farm.nationalId })}
            </p>
          )}
          {isManager && (
            <Link
              href="/exploitation"
              className="pointer-events-auto mt-2 inline-flex min-h-9 max-lg:min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline lg:mt-4"
            >
              {t("edit.link")}
            </Link>
          )}
        </Caption>
      }
      corner={<AccountMenu user={user} />}
      isLogoInMenu
    >
      <TeamPanel
        userId={user.id}
        members={members}
        invitations={withoutAnswered(invitations)}
        isManager={isManager}
        canMail={user.isEmailVerified}
      />
      <AutoRefresh />
    </PortalView>
  );
}

/** Keeps the last invitation of each address: a refusal disappears once sent again. */
function withoutAnswered(invitations: Invitation[]): Invitation[] {
  const seen = new Set<string>();
  return invitations.filter(({ email, status }) => {
    if (seen.has(email)) return false;
    seen.add(email);
    return status !== "ACCEPTED";
  });
}
