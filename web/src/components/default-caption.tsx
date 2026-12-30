import { useTranslations } from "next-intl";
import { Caption } from "./portal-view";

export function DefaultCaption() {
  const t = useTranslations("Portal");
  return <Caption title={t("title")} subtitle={t("subtitle")} />;
}
