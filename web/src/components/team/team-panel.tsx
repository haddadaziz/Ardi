"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  cancelInvitation,
  inviteTechnician,
  leaveFarm,
  mailInvitation,
  removeMember,
  renewInvitation,
} from "@/app/farm-actions";
import { Remove } from "@/components/livestock/parts";
import { PageHeading } from "@/components/page-heading";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { Invitation, Member } from "@/lib/api";
import { TeamPins } from "./team-pins";
import { useShowInvitationDay } from "./use-show-invitation-day";

type TeamPanelProps = {
  userId: string;
  members: Member[];
  /** Invitations without a positive answer. */
  invitations: Invitation[];
  /** The manager invites and removes the technicians. */
  isManager: boolean;
  /** False until the manager has confirmed their own address. */
  canMail: boolean;
};

/** The team as a list, and as pins on the fields: pointing at one lights up the other. */
export function TeamPanel(props: TeamPanelProps) {
  const { userId, members, invitations, isManager, canMail } = props;
  const t = useTranslations("Team");
  const [activeId, setActiveId] = useState<string | null>(null);
  const pending = invitations.filter(
    ({ status, isExpired }) => status === "PENDING" && !isExpired,
  );

  const rowProps = (id: string) => ({
    onPointerEnter: () => setActiveId(id),
    onPointerLeave: () => setActiveId(null),
    "data-active": id === activeId,
    className:
      "flex animate-reveal flex-wrap items-center gap-x-3 px-4 py-3 transition-colors duration-200 data-[active=true]:bg-lime/8",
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
      {isManager && <InviteForm invitations={invitations} canMail={canMail} />}

      <ul className="team-list min-h-0 divide-y divide-line rounded-2xl border border-line bg-surface">
        {members.map(({ id, fullName, email, role }) => (
          <li key={id} {...rowProps(id)}>
            <Avatar name={fullName} className="size-10" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">
                {fullName}
                {id === userId && (
                  <span className="font-normal text-muted"> {t("you")}</span>
                )}
              </p>
              <p className="text-sm wrap-anywhere text-muted">
                <Email address={email} />
              </p>
            </div>
            <span className="text-sm text-muted">{t(`roles.${role}`)}</span>
            {isManager && role === "TECHNICIAN" && (
              <div className="w-full ps-13 pt-1">
                <Remove
                  isSmall
                  label={t("remove")}
                  confirm={t("removeConfirm")}
                  question={t("removeQuestion", { name: fullName })}
                  hint={t("removeHint")}
                  action={() => removeMember(id)}
                />
              </div>
            )}
          </li>
        ))}
        {invitations.map((invitation) => (
          <li key={invitation.id} {...rowProps(invitation.id)}>
            <InvitationRow invitation={invitation} />
          </li>
        ))}
      </ul>
      {!isManager && (
        <Remove
          isSmall
          label={t("leave")}
          confirm={t("leaveConfirm")}
          keep={t("stay")}
          question={t("leaveQuestion")}
          hint={t("leaveHint")}
          action={leaveFarm}
        />
      )}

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

function InviteForm({
  invitations,
  canMail,
}: Pick<TeamPanelProps, "invitations" | "canMail">) {
  const t = useTranslations("Team");
  const { state, isPending, fieldErrors, formProps } =
    useForm(inviteTechnician);
  const { email: error } = fieldErrors;
  const created = invitations.find(({ id }) => id === state.successId);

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
        {created && canMail
          ? t(created.mailedAt ? "sent" : "notMailed")
          : t(canMail ? "howItWorks" : "needsAddress")}
      </p>
    </form>
  );
}

/** Too long for a phone, it is cut after its "@" first. */
function Email({ address }: { address: string }) {
  const domain = address.lastIndexOf("@") + 1;
  return (
    <>
      {address.slice(0, domain)}
      <wbr />
      {address.slice(domain)}
    </>
  );
}

function InvitationRow({ invitation }: { invitation: Invitation }) {
  const t = useTranslations("Team");
  const showDay = useShowInvitationDay();
  const { id, email, status, isExpired, expiresAt, mailedAt } = invitation;
  const [isPending, startTransition] = useTransition();
  const [errorCode, setErrorCode] = useState<string>();
  const [isMailed, setIsMailed] = useState(false);

  if (status !== "PENDING") {
    return (
      <>
        <Avatar name={email} isPending className="size-10 opacity-50" />
        <p className="min-w-0 flex-1 font-semibold wrap-anywhere text-muted">
          <Email address={email} />
        </p>
        <span className="text-sm text-alert">{t("rejected")}</span>
      </>
    );
  }

  const run = (action: () => Promise<string | undefined>) => () => {
    if (isPending) return;
    startTransition(async () => setErrorCode(await action()));
  };
  const mail = run(async () => {
    const error = await mailInvitation(id);
    setIsMailed(!error);
    return error;
  });
  return (
    <>
      <Avatar
        name={email}
        isPending
        className={`size-10 ${isExpired ? "opacity-50" : ""}`}
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold wrap-anywhere">
          <Email address={email} />
        </p>
        <p className={`text-sm ${isExpired ? "text-alert" : "text-muted"}`}>
          {t(isExpired ? "expired" : "pendingUntil", {
            date: showDay(expiresAt),
          })}
        </p>
        {!isExpired && !mailedAt && (
          <p className="text-sm text-alert">{t("noMail")}</p>
        )}
        <div className="flex flex-wrap gap-x-5 text-sm">
          {isExpired ? (
            <button
              type="button"
              aria-disabled={isPending}
              onClick={run(() => renewInvitation(email))}
              className="min-h-9 max-lg:min-h-11 cursor-pointer rounded-xl font-semibold text-lime underline-offset-4 hover:underline aria-disabled:cursor-progress aria-disabled:opacity-50"
            >
              {t("renew")}
            </button>
          ) : (
            <>
              <button
                type="button"
                aria-disabled={isPending}
                onClick={mail}
                className="min-h-9 max-lg:min-h-11 cursor-pointer rounded-xl font-semibold text-lime underline-offset-4 hover:underline aria-disabled:cursor-progress aria-disabled:opacity-50"
              >
                <span aria-live="polite">
                  {t(isMailed ? "mailed" : mailedAt ? "mailAgain" : "mail")}
                </span>
              </button>
              <CopyButton
                label={t("copyLink")}
                getText={() =>
                  `${window.location.origin}/inscription?email=${encodeURIComponent(email)}`
                }
              />
            </>
          )}
          <button
            type="button"
            aria-disabled={isPending}
            onClick={run(() => cancelInvitation(id))}
            className="min-h-9 max-lg:min-h-11 cursor-pointer rounded-xl font-semibold text-muted underline-offset-4 hover:text-ink hover:underline aria-disabled:cursor-progress aria-disabled:opacity-50"
          >
            {t(isExpired ? "removeInvitation" : "cancel")}
          </button>
        </div>
        <FormAlert code={isPending ? undefined : errorCode} />
      </div>
    </>
  );
}
