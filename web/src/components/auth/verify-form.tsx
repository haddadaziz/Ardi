"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { verifyEmail } from "@/app/account-actions";
import { PageHeading } from "@/components/page-heading";
import { Button, buttonStyle } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";

type VerifyFormProps = { token: string; isVerified: boolean };

/**
 * A button and not the link itself: the filters of some mailboxes open every link, and
 * would use this one before the person does.
 */
export function VerifyForm({ token, isVerified }: VerifyFormProps) {
  const t = useTranslations("Verify");
  const { state, isPending, formProps } = useForm(verifyEmail);

  if (isVerified || state.successId) {
    return (
      <div role="status">
        <PageHeading title={t("doneTitle")} subtitle={t("doneSubtitle")} />
        <Link href="/" className={`${buttonStyle("primary")} mt-gap`}>
          {t("continue")}
        </Link>
      </div>
    );
  }
  const errorCode = isPending ? undefined : state.errorCode;
  return (
    <>
      <PageHeading title={t("title")} subtitle={t("subtitle")} />
      <form {...formProps} className="mt-gap space-y-gap">
        <input type="hidden" name="token" value={token} />
        <FormAlert code={errorCode} />
        {errorCode === "LINK_EXPIRED" ? (
          <>
            <p className="text-pretty text-muted">{t("expiredHint")}</p>
            <Link href="/" className={buttonStyle("primary")}>
              {t("continue")}
            </Link>
          </>
        ) : (
          <Button type="submit" pending={isPending}>
            {t("submit")}
          </Button>
        )}
      </form>
    </>
  );
}
