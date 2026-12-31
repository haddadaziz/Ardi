import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { PageHeading } from "@/components/page-heading";
import type { SupervisedFarmDetail } from "@/lib/admin";
import { AccountTable } from "./account-table";
import { Tiles, useDates } from "./parts";

/** How a farm uses Ardi. Its prices, its results and its place stay private. */
export function FarmSheet({ farm }: { farm: SupervisedFarmDetail }) {
  const t = useTranslations("Admin");
  const tFarm = useTranslations("Farm");
  const tRegions = useTranslations("Regions");
  const format = useFormatter();
  const { showDay } = useDates();
  const { usage } = farm;
  return (
    <>
      <div>
        <Link
          href="/administration"
          className="mb-2 inline-flex min-h-9 max-lg:min-h-11 items-center font-semibold text-lime underline-offset-4 hover:underline"
        >
          {t("back")}
        </Link>
        <PageHeading
          title={farm.name}
          subtitle={`${tFarm(`kinds.${farm.type}`)} · ${tRegions(farm.region)}`}
        />
        {farm.description && (
          <p className="mt-2 text-pretty wrap-anywhere">{farm.description}</p>
        )}
        <p className="mt-2 text-sm text-pretty text-muted">
          {t("since", { date: showDay(farm.createdAt) })}{" "}
          {farm.lastSeenAt
            ? t("visitedOn", { date: showDay(farm.lastSeenAt) })
            : t("neverVisited")}
        </p>
      </div>
      <Tiles
        tiles={[
          {
            label: t("parcels"),
            value: format.number(farm.parcels),
            note: t("hectares", {
              area: Math.round(farm.parcelHectares * 10) / 10,
            }),
          },
          ...(["buildings", "herds", "tasks", "lots"] as const).map(
            (key) => ({ label: t(key), value: format.number(usage[key]) }),
          ),
          {
            label: t("pendingInvitations"),
            value: format.number(usage.pendingInvitations),
          },
        ]}
      />
      <section className="space-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">{t("team")}</h2>
        <AccountTable accounts={farm.team} hasFarm={false} />
      </section>
      <p className="text-sm text-pretty text-muted">{t("privacy")}</p>
    </>
  );
}
