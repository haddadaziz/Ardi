import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import type { SupervisedFarm } from "@/lib/admin";
import { Table, useDates } from "./parts";

export function FarmTable({ farms }: { farms: SupervisedFarm[] }) {
  const t = useTranslations("Admin");
  const tFarm = useTranslations("Farm");
  const tRegions = useTranslations("Regions");
  const format = useFormatter();
  const { showDay, showVisit } = useDates();
  return (
    <Table
      caption={t("farms")}
      empty={t("noFarm")}
      columns={[
        { label: t("farm") },
        { label: t("region"), isWide: true },
        { label: t("members"), isWide: true },
        { label: t("parcels"), isWide: true },
        { label: t("createdOn"), isWide: true },
        { label: t("lastVisit") },
      ]}
      rows={farms.map((farm) => ({
        key: farm.id,
        cells: [
          <Link
            key="name"
            href={`/administration/exploitations/${farm.id}`}
            className="flex min-h-11 flex-col justify-center underline-offset-4 hover:underline"
          >
            <span className="font-semibold wrap-anywhere">{farm.name}</span>
            <span className="text-sm text-muted">
              {tFarm(`types.${farm.type}`)} · {farm.managerName}
            </span>
            <span className="text-sm text-muted md:hidden">
              {tRegions(farm.region)}
            </span>
          </Link>,
          tRegions(farm.region),
          format.number(farm.members),
          format.number(farm.parcels),
          showDay(farm.createdAt),
          showVisit(farm.lastSeenAt),
        ],
      }))}
    />
  );
}
