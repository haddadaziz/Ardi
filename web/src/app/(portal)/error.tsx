"use client";

import { useTranslations } from "next-intl";
import { PageHeading } from "@/components/page-heading";
import { DefaultCaption } from "@/components/default-caption";
import { PortalView } from "@/components/portal-view";
import { Button } from "@/components/ui/button";

export default function PortalError({ retry }: { retry: () => void }) {
  const t = useTranslations("Error");

  return (
    <PortalView caption={<DefaultCaption />}>
      <div role="alert" className="animate-rise lg:my-auto">
        <PageHeading title={t("title")} subtitle={t("subtitle")} />
        <Button onClick={retry} className="mt-6">
          {t("retry")}
        </Button>
      </div>
    </PortalView>
  );
}
