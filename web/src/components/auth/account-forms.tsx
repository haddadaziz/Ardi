"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { changePassword, renameUser } from "@/app/account-actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import type { User } from "@/lib/api";
import { MIN_PASSWORD_LENGTH } from "./auth-form";
import { PasswordField } from "./password-field";

/** What someone changes in their own account. Each part is saved on its own. */
export function AccountForms({ user }: { user: User }) {
  return (
    <div className="mt-gap space-y-gap divide-y divide-line">
      <NameForm user={user} />
      <PasswordForm email={user.email} />
    </div>
  );
}

function NameForm({ user }: { user: User }) {
  const t = useTranslations("AccountForm");
  const tAuth = useTranslations("Auth");
  const { state, isPending, fieldErrors, formProps } = useForm(renameUser);
  return (
    // Emptied after a success, it would show the name of before.
    <form key={user.fullName} {...formProps} className="space-y-gap pb-gap">
      <Field
        label={tAuth("fullName")}
        name="fullName"
        autoComplete="name"
        required
        minLength={2}
        maxLength={100}
        defaultValue={user.fullName}
        error={fieldErrors.fullName && tAuth("errors.fullName")}
      />
      <Field
        label={tAuth("email")}
        type="email"
        value={user.email}
        readOnly
      />
      <p className="text-sm text-pretty text-muted">{t("emailHint")}</p>
      <FormAlert code={isPending ? undefined : state.errorCode} />
      <Button type="submit" variant="outline" pending={isPending}>
        {t("saveName")}
      </Button>
      <Done isShown={Boolean(state.successId) && !isPending}>
        {t("nameSaved")}
      </Done>
    </form>
  );
}

function PasswordForm({ email }: { email: string }) {
  const t = useTranslations("AccountForm");
  const tAuth = useTranslations("Auth");
  const { state, isPending, fieldErrors, formProps } = useForm(changePassword);
  return (
    <form key={state.successId} {...formProps} className="space-y-gap">
      {/* Tells the password manager of the browser which account it is. */}
      <input
        type="text"
        name="username"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      <PasswordField
        label={t("currentPassword")}
        name="currentPassword"
        autoComplete="current-password"
        error={fieldErrors.currentPassword && t("wrongPassword")}
      />
      <PasswordField
        label={t("newPassword")}
        autoComplete="new-password"
        minLength={MIN_PASSWORD_LENGTH}
        error={
          fieldErrors.password &&
          tAuth("errors.password", { count: MIN_PASSWORD_LENGTH })
        }
      />
      <FormAlert code={isPending ? undefined : state.errorCode} />
      <Button type="submit" pending={isPending}>
        {t("savePassword")}
      </Button>
      <Done isShown={Boolean(state.successId) && !isPending}>
        {t("passwordSaved")}
      </Done>
    </form>
  );
}

/** Its place exists from the start, so that it is read aloud. */
function Done({ isShown, children }: { isShown: boolean; children: ReactNode }) {
  return (
    <p role="status" className="text-pretty text-lime empty:hidden">
      {isShown && children}
    </p>
  );
}
