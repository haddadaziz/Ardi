"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { sendVerification } from "@/app/account-actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";

/** Sends the link that confirms the address again. */
export function ResendLink() {
  const t = useTranslations("Verify");
  const [isPending, startSending] = useTransition();
  const [result, setResult] = useState<{ errorCode?: string }>();

  return (
    <div className="space-y-3">
      <Button
        variant="outline"
        pending={isPending}
        onClick={() =>
          startSending(async () =>
            setResult({ errorCode: await sendVerification() }),
          )
        }
      >
        {t("resend")}
      </Button>
      <FormAlert code={isPending ? undefined : result?.errorCode} />
      <p role="status" className="text-sm text-pretty text-muted empty:hidden">
        {result && !result.errorCode && !isPending && t("resent")}
      </p>
    </div>
  );
}
