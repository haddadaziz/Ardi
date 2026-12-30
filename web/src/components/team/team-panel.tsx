"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { cancelInvitation, inviteTechnician } from "@/app/farm-actions";
import { PageHeading } from "@/components/page-heading";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Invitation, Member } from "@/lib/api";
import { TeamPins } from "./team-pins";

type TeamPanelProps = {
  userId: string;
  members: Member[];
  /** Invitations without a positive answer. */
  invitations: Invitation[];
  canInvite: boolean;
};

/** The team as a list, and as pins on the fields: pointing at one lights up the other. */
export function TeamPanel(props: TeamPanelProps) {
  const { userId, members, invitations, canInvite } = props;
  const t = useTranslations("Team");
  const [activeId, setActiveId] = useState<string | null>(null);
  const pending = invitations.filter(({ status }) => status === "PENDING");

  const rowProps = (id: string) => ({
    onPointerEnter: () => setActiveId(id),
    onPointerLeave: () => setActiveId(null),
    "data-active": id === activeId,
    className:
      "flex animate-reveal items-center gap-3 px-4 py-3 transition-colors duration-200 data-[active=true]:bg-lime/8",
  });

  return (
    <div className="flex min-h-0 grow animate-rise flex-col gap-gap lg:mt-2">
      <PageHeading
        title={t("title")}
        subtitle={t("summary", {
          members: members.length,
          pending: pending.length,
        })}
      />
      {canInvite && <InviteForm />}

      <ul className="team-list min-h-0 divide-y divide-line rounded-2xl border border-line bg-surface">
        {members.map(({ id, fullName, email, role }) => (
          <li key={id} {...rowProps(id)}>
            <Avatar name={fullName} className="size-10" />
            <div className="min-w-0 grow">
              <p className="truncate font-semibold">
                {fullName}
                {id === userId && (
                  <span className="font-normal text-muted"> {t("you")}</span>
                )}
              </p>
              <p className="truncate text-sm text-muted">{email}</p>
            </div>
            <span className="text-sm text-muted">{t(`roles.${role}`)}</span>
          </li>
        ))}
        {invitations.map((invitation) => (
          <li key={invitation.id} {...rowProps(invitation.id)}>
            <InvitationRow invitation={invitation} />
          </li>
        ))}
      </ul>

      <TeamPins
        people={[
          ...members.map(({ id, fullName }) => ({ id, name: fullName })),
          ...pending.map(({ id, email }) => ({
            id,
            name: email,
            isPending: true,
          })),
        ]}
        activeId={activeId}
        onPoint={setActiveId}
      />
    </div>
  );
}

function InviteForm() {
  const t = useTranslations("Team");
  const { state, isPending, fieldErrors, formProps } =
    useForm(inviteTechnician);
  const { email: error } = fieldErrors;

  return (
    <form {...formProps} className="space-y-gap">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <Field
          label={t("invite")}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder={t("emailPlaceholder")}
          required
          maxLength={254}
          error={error && t(`errors.${error === "taken" ? "invalid" : error}`)}
        />
        <Button type="submit" pending={isPending}>
          {t("send")}
        </Button>
      </div>
      <FormAlert code={isPending ? undefined : state.errorCode} />
      <p role="status" className="text-sm text-pretty text-muted">
        {t(state.successId ? "sent" : "howItWorks")}
      </p>
    </form>
  );
}

function InvitationRow({ invitation }: { invitation: Invitation }) {
  const t = useTranslations("Team");
  const { id, email, status } = invitation;
  const [isCancelling, startCancelling] = useTransition();

  if (status !== "PENDING") {
    return (
      <>
        <Avatar name={email} isPending className="size-10 opacity-50" />
        <p className="min-w-0 grow truncate font-semibold text-muted">
          {email}
        </p>
        <span className="text-sm text-alert">{t("rejected")}</span>
      </>
    );
  }

  return (
    <>
      <Avatar name={email} isPending className="size-10" />
      <div className="min-w-0 grow">
        <div className="flex items-baseline justify-between gap-3">
          <p className="truncate font-semibold">{email}</p>
          <span className="shrink-0 text-sm text-muted">{t("pending")}</span>
        </div>
        <div className="flex gap-5 text-sm">
          <CopyButton
            label={t("copyLink")}
            getText={() =>
              `${window.location.origin}/inscription?email=${encodeURIComponent(email)}`
            }
          />
          <button
            type="button"
            aria-disabled={isCancelling}
            onClick={() =>
              !isCancelling &&
              startCancelling(async () => {
                await cancelInvitation(id);
              })
            }
            className="min-h-9 cursor-pointer rounded-xl font-semibold text-muted underline-offset-4 hover:text-ink hover:underline aria-disabled:cursor-progress aria-disabled:opacity-50"
          >
            {t("cancel")}
          </button>
        </div>
      </div>
    </>
  );
}
