"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { answerInvitation } from "@/app/farm-actions";
import { AccountMenu } from "@/components/account-menu";
import { RegionMap } from "@/components/farm/region-map";
import { PageHeading } from "@/components/page-heading";
import { Caption, PortalView } from "@/components/portal-view";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { FormAlert } from "@/components/ui/form-alert";
import type { ReceivedInvitation, User } from "@/lib/api";
import { useShowInvitationDay } from "./use-show-invitation-day";

type ReceivedInvitationsProps = {
  user: User;
  invitations: ReceivedInvitation[];
};

/** What a technician without a farm sees: the map shows where each one invites them. */
export function ReceivedInvitations(props: ReceivedInvitationsProps) {
  const { user, invitations } = props;
  const t = useTranslations("Received");
  const tRegions = useTranslations("Regions");
  const [pointedId, setPointedId] = useState<string>();
  const [errorCode, setErrorCode] = useState<string>();
  const shown =
    invitations.find(({ id }) => id === pointedId) ?? invitations.at(0);

  return (
    <PortalView
      scene={<RegionMap region={shown?.farm.region ?? null} />}
      captionPlace="top"
      caption={
        <Caption
          title={shown?.farm.name ?? t("mapTitle")}
          subtitle={shown ? tRegions(shown.farm.region) : t("mapSubtitle")}
        />
      }
      corner={<AccountMenu user={user} />}
    >
      <div className="animate-rise space-y-gap lg:my-auto">
        <PageHeading
          title={t("title", { name: user.fullName.split(" ")[0] })}
          subtitle={t("summary", { count: invitations.length })}
        />
        <FormAlert code={errorCode} />
        {invitations.length === 0 && (
          <div className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-pretty text-muted">{t("empty")}</p>
            <p className="mt-3 text-lg font-semibold wrap-anywhere">
              {user.email}
            </p>
            <CopyButton label={t("copyEmail")} getText={() => user.email} />
          </div>
        )}
        <ul className="space-y-gap">
          {invitations.map((invitation) => (
            <li
              key={invitation.id}
              onPointerEnter={() => setPointedId(invitation.id)}
              onFocus={() => setPointedId(invitation.id)}
            >
              <InvitationCard invitation={invitation} onError={setErrorCode} />
            </li>
          ))}
        </ul>
      </div>
    </PortalView>
  );
}

function InvitationCard({
  invitation: { id, inviterName, farm, expiresAt },
  onError,
}: {
  invitation: ReceivedInvitation;
  onError: (code: string | undefined) => void;
}) {
  const t = useTranslations("Received");
  const tFarm = useTranslations("Farm");
  const tRegions = useTranslations("Regions");
  const showDay = useShowInvitationDay();
  const [answer, setAnswer] = useState<"accept" | "reject">();
  const [isPending, startAnswering] = useTransition();

  function send(choice: "accept" | "reject") {
    if (isPending) return;
    setAnswer(choice);
    startAnswering(async () => onError(await answerInvitation(id, choice)));
  }

  return (
    <article className="animate-reveal rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-semibold wrap-anywhere">{farm.name}</h2>
      <p className="text-muted">
        {tFarm(`kinds.${farm.type}`)} · {tRegions(farm.region)}
      </p>
      {farm.description && (
        <p className="mt-3 text-pretty wrap-anywhere">{farm.description}</p>
      )}
      <p className="mt-3 text-sm text-muted">
        {t("invitedBy", { name: inviterName })}{" "}
        {t("until", { date: showDay(expiresAt) })}
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button
          pending={isPending && answer === "accept"}
          onClick={() => send("accept")}
        >
          {t("accept")}
        </Button>
        <Button
          variant="outline"
          pending={isPending && answer === "reject"}
          onClick={() => send("reject")}
        >
          {t("reject")}
        </Button>
      </div>
    </article>
  );
}
