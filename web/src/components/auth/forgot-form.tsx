"use client";

import { useTranslations } from "next-intl";
import { askNewPassword } from "@/app/account-actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { useForm } from "@/components/ui/use-form";

export function ForgotForm() {
  const t = useTranslations("Forgot");
  const tAuth = useTranslations("Auth");
  const { state, isPending, fieldErrors, formProps } = useForm(askNewPassword);

  return (
    <form {...formProps} className="mt-gap space-y-gap">
      <Field
        label={tAuth("email")}
        name="email"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder={tAuth("emailPlaceholder")}
        required
        maxLength={254}
        error={fieldErrors.email && tAuth("errors.email")}
      />
      <FormAlert code={isPending ? undefined : state.errorCode} />
      <Button type="submit" pending={isPending}>
        {t("submit")}
      </Button>
      {/* The same text for an unknown address: it reveals nobody's account. */}
      <p role="status" className="text-pretty">
        {state.successId && !isPending && t("sent")}
      </p>
    </form>
  );
}
