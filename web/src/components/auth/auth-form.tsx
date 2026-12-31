"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { login, register } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ChoiceField } from "@/components/ui/choice-field";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";
import { PasswordField } from "./password-field";

export const MIN_PASSWORD_LENGTH = 8;
const roles = ["MANAGER", "TECHNICIAN"] as const;
const actions = { login, register };

type AuthFormProps = {
  mode: keyof typeof actions;
  /** Address of an invited technician, from the link sent by the manager. */
  invitedEmail?: string;
};

export function AuthForm({ mode, invitedEmail }: AuthFormProps) {
  const t = useTranslations("Auth");
  const isRegister = mode === "register";
  const { state, isPending, fieldErrors, formProps } = useForm(actions[mode]);

  const errorOf = (field: "fullName" | "email" | "password") => {
    if (!fieldErrors[field]) return undefined;
    if (fieldErrors[field] === "taken") return t("errors.emailTaken");
    return field === "password" && !isRegister
      ? t("errors.passwordEmpty")
      : t(`errors.${field}`, { count: MIN_PASSWORD_LENGTH });
  };

  return (
    <form {...formProps} className="mt-gap space-y-gap">
      {isRegister && (
        <>
          {/* The landscape behind follows this choice, see globals.css. */}
          <ChoiceField
            label={t("role")}
            name="role"
            options={roles.map((role) => [role, t(`roles.${role}`)])}
            defaultValue={invitedEmail ? "TECHNICIAN" : "MANAGER"}
          />
          <Field
            label={t("fullName")}
            name="fullName"
            autoComplete="name"
            required
            minLength={2}
            maxLength={100}
            error={errorOf("fullName")}
          />
        </>
      )}
      <Field
        label={t("email")}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder={t("emailPlaceholder")}
        defaultValue={invitedEmail}
        required
        maxLength={254}
        error={errorOf("email")}
      />
      <PasswordField
        autoComplete={isRegister ? "new-password" : "current-password"}
        minLength={isRegister ? MIN_PASSWORD_LENGTH : undefined}
        error={errorOf("password")}
      />
      {!isRegister && (
        <Link
          href="/mot-de-passe-oublie"
          className="inline-flex min-h-9 max-lg:min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("forgot")}
        </Link>
      )}

      <FormAlert code={isPending ? undefined : state.errorCode} />

      <Button type="submit" pending={isPending}>
        {t(isPending ? `${mode}.pending` : `${mode}.submit`)}
      </Button>
    </form>
  );
}
