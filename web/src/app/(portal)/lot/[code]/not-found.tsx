import { useTranslations } from "next-intl";
import { DefaultCaption } from "@/components/default-caption";
import { PageHeading } from "@/components/page-heading";
import { PortalView } from "@/components/portal-view";

export default function PublicLotNotFound() {
  const t = useTranslations("PublicLot");
  return (
    <PortalView caption={<DefaultCaption />}>
      <div className="animate-rise lg:my-auto">
        <PageHeading title={t("missing")} subtitle={t("missingHint")} />
      </div>
    </PortalView>
  );
}
