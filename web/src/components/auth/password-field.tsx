"use client";

import { useTranslations } from "next-intl";
import { type ComponentProps, useState } from "react";
import { Field } from "@/components/ui/field";
import { PasswordSprout } from "./password-sprout";

type PasswordFieldProps = Omit<
  ComponentProps<typeof Field>,
  "label" | "type"
> & { label?: string };

export function PasswordField({
  label,
  name = "password",
  minLength,
  ...props
}: PasswordFieldProps) {
  const t = useTranslations("Auth");
  const [isVisible, setIsVisible] = useState(false);
  const [length, setLength] = useState(0);

  return (
    <Field
      {...props}
      label={label ?? t("password")}
      name={name}
      type={isVisible ? "text" : "password"}
      required
      minLength={minLength}
      maxLength={128}
      onInput={(event) => setLength(event.currentTarget.value.length)}
      hint={minLength && <PasswordSprout length={length} minLength={minLength} />}
      adornment={
        <button
          type="button"
          onClick={() => setIsVisible(!isVisible)}
          aria-label={t("showPassword")}
          aria-pressed={isVisible}
          className="absolute inset-y-1 end-1 grid w-11 cursor-pointer place-items-center rounded-xl text-muted transition-colors hover:text-ink"
        >
          <EyeIcon isCrossed={isVisible} />
        </button>
      }
    />
  );
}

function EyeIcon({ isCrossed }: { isCrossed: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-5 fill-none stroke-current stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
      <circle cx="12" cy="12" r="2.75" />
      <path
        d="M4 4l16 16"
        pathLength={1}
        className="transition-[stroke-dashoffset] duration-300 [stroke-dasharray:1]"
        style={{ strokeDashoffset: isCrossed ? 0 : 1 }}
      />
    </svg>
  );
}
