"use client";

import { useTranslations } from "next-intl";
import { PageHeading } from "@/components/page-heading";
import { Button } from "@/components/ui/button";

export default function AdminError({ retry }: { retry: () => void }) {
  const t = useTranslations("Error");
  return (
    <div role="alert" className="max-w-sm space-y-6">
      <PageHeading title={t("title")} subtitle={t("subtitle")} />
      <Button onClick={retry}>{t("retry")}</Button>
    </div>
  );
}
