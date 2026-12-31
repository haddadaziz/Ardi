"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { resetPassword } from "@/app/account-actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import { MIN_PASSWORD_LENGTH } from "./auth-form";
import { PasswordField } from "./password-field";

export function ResetForm({ token }: { token: string }) {
  const t = useTranslations("Reset");
  const tAuth = useTranslations("Auth");
  const { state, isPending, fieldErrors, formProps } = useForm(resetPassword);
  const errorCode = isPending ? undefined : state.errorCode;

  return (
    <form {...formProps} className="mt-gap space-y-gap">
      <input type="hidden" name="token" value={token} />
      <PasswordField
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        error={
          fieldErrors.password &&
          tAuth("errors.password", { count: MIN_PASSWORD_LENGTH })
        }
      />
      <FormAlert code={errorCode} />
      {errorCode === "LINK_EXPIRED" && (
        <Link
          href="/mot-de-passe-oublie"
          className="inline-flex min-h-9 max-lg:min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("askAgain")}
        </Link>
      )}
      <Button type="submit" pending={isPending}>
        {t("submit")}
      </Button>
    </form>
  );
}
