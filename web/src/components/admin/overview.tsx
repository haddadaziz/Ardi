import { useFormatter, useTranslations } from "next-intl";
import type { AdminOverview } from "@/lib/admin";
import { Tiles } from "./parts";

export function Overview({ overview }: { overview: AdminOverview }) {
  const t = useTranslations("Admin");
  const format = useFormatter();
  const { farms, newFarms, activeFarms, managers, technicians } = overview;
  return (
    <Tiles
      tiles={[
        {
          label: t("farms"),
          value: format.number(farms),
          note: t("newFarms", { count: newFarms }),
        },
        {
          label: t("activeFarms"),
          value: format.number(activeFarms),
          note: t("activeHint"),
        },
        {
          label: t("cultivated"),
          value: t("hectares", { area: Math.round(overview.parcelHectares) }),
        },
        {
          label: t("people"),
          value: format.number(managers + technicians),
          note: t("peopleHint", { managers, technicians }),
        },
        {
          label: t("unverified"),
          value: format.number(overview.unverifiedAccounts),
        },
        {
          label: t("withoutFarm"),
          value: format.number(overview.accountsWithoutFarm),
        },
      ]}
    />
  );
}
