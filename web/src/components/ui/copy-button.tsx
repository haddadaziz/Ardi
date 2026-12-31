"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

type CopyButtonProps = {
  label: string;
  /** Called at the click, because the address of the site is only known in the browser. */
  getText: () => string;
};

export function CopyButton({ label, getText }: CopyButtonProps) {
  const t = useTranslations("Copy");
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2_500);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(getText());
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-9 max-lg:min-h-11 cursor-pointer rounded-xl font-semibold text-lime underline-offset-4 hover:underline"
    >
      <span aria-live="polite">{status === "idle" ? label : t(status)}</span>
    </button>
  );
}
