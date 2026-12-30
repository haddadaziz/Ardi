"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  type FormEvent,
  startTransition,
  useActionState,
  useEffect,
  useRef,
  useState,
} from "react";
import { type FormState, login, register } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordField } from "./password-field";
import { RoleField } from "./role-field";

const MIN_PASSWORD_LENGTH = 8;
const knownErrors = [
  "INVALID_CREDENTIALS",
  "EMAIL_TAKEN",
  "TOO_MANY_REQUESTS",
  "API_UNREACHABLE",
] as const;

const modes = {
  login: { action: login, otherPage: "/inscription" },
  register: { action: register, otherPage: "/connexion" },
};

export function AuthForm({ mode }: { mode: keyof typeof modes }) {
  const t = useTranslations("Auth");
  const { action, otherPage } = modes[mode];
  const isRegister = mode === "register";
  const [state, submit, isPending] = useActionState<FormState, FormData>(action, {
    invalidFields: [],
  });
  const { invalidFields, check, clearCorrected, checkAll } = useInvalidFields(state);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.invalidFields.length > 0) focusFirstInvalid(form.current);
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    // Submitted by hand: React would otherwise empty the form after a refusal.
    event.preventDefault();
    if (isPending) return;
    if (!checkAll(event.currentTarget)) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => submit(data));
  }

  const errorOf = (field: "fullName" | "email" | "password") => {
    if (!invalidFields.includes(field)) return undefined;
    return field === "password" && !isRegister
      ? t("errors.passwordEmpty")
      : t(`errors.${field}`, { count: MIN_PASSWORD_LENGTH });
  };

  return (
    <form
      ref={form}
      action={submit}
      onSubmit={handleSubmit}
      onInput={(event) => clearCorrected(event.target)}
      onBlur={(event) => {
        // Not when the submit button is pressed: a new message would move it away.
        if (event.relatedTarget instanceof HTMLInputElement) check(event.target);
      }}
      noValidate
      className="mt-6 space-y-5"
    >
      {isRegister && (
        <>
          <RoleField />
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
        required
        maxLength={254}
        error={errorOf("email")}
      />
      <PasswordField
        autoComplete={isRegister ? "new-password" : "current-password"}
        minLength={isRegister ? MIN_PASSWORD_LENGTH : undefined}
        error={errorOf("password")}
      />

      <div role="alert">
        {state.errorCode && !isPending && (
          <p className="animate-reveal rounded-2xl border border-alert/40 bg-alert/10 px-4 py-3 text-alert">
            {t(
              `errors.${knownErrors.find((code) => code === state.errorCode) ?? "UNKNOWN"}`,
            )}
          </p>
        )}
      </div>

      <Button type="submit" pending={isPending}>
        {t(isPending ? `${mode}.pending` : `${mode}.submit`)}
      </Button>

      <p className="text-muted">
        {t(`${mode}.question`)}{" "}
        <Link
          href={otherPage}
          className="font-semibold whitespace-nowrap text-lime underline-offset-4 hover:underline"
        >
          {t(`${mode}.otherPage`)}
        </Link>
      </p>
    </form>
  );
}

/** Checked by the browser when leaving a field and on submit, then by the API. */
function useInvalidFields(state: FormState) {
  const [invalidFields, setInvalidFields] = useState<string[]>([]);
  const [checkedState, setCheckedState] = useState(state);
  if (state !== checkedState) {
    setCheckedState(state);
    setInvalidFields(state.invalidFields);
  }

  function check(target: EventTarget) {
    // An empty field is only reported on submit: the user may just be passing by.
    if (!(target instanceof HTMLInputElement) || !target.value) return;
    if (target.validity.valid) return;
    const { name } = target;
    setInvalidFields((fields) => [...new Set([...fields, name])]);
  }

  function clearCorrected(target: EventTarget) {
    if (!(target instanceof HTMLInputElement) || !target.validity.valid) return;
    const { name } = target;
    setInvalidFields((fields) => fields.filter((field) => field !== name));
  }

  function checkAll(form: HTMLFormElement): boolean {
    const invalid = [
      ...form.querySelectorAll<HTMLInputElement>("input:invalid"),
    ];
    setInvalidFields(invalid.map(({ name }) => name));
    invalid[0]?.focus();
    return invalid.length === 0;
  }

  return { invalidFields, check, clearCorrected, checkAll };
}

function focusFirstInvalid(form: HTMLFormElement | null) {
  form?.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
}
