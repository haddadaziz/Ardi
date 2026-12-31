import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { FarmTable } from "@/components/admin/farm-table";
import { Overview } from "@/components/admin/overview";
import { PageHeading } from "@/components/page-heading";
import { SearchBar } from "@/components/admin/search-bar";
import { Pages } from "@/components/admin/pages";
import { regions } from "@/components/farm/regions";
import type { AdminOverview, Page, SupervisedFarm } from "@/lib/admin";
import { queryOf, readFilters } from "@/lib/admin";
import { readAsUser, requireAdmin } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: t("farms") };
}

/** The state of the platform, then its farms. */
export default async function AdminFarmsPage({
  searchParams,
}: PageProps<"/administration">) {
  await requireAdmin();
  const codes = regions.map(({ code }) => code);
  const filters = readFilters(await searchParams, codes);
  const [overview, farms, t, tRegions] = await Promise.all([
    readAsUser<AdminOverview>("/admin/overview"),
    readAsUser<Page<SupervisedFarm>>(`/admin/farms?${queryOf(filters, "region")}`),
    getTranslations("Admin"),
    getTranslations("Regions"),
  ]);
  return (
    <>
      <PageHeading title={t("title")} subtitle={t("subtitle")} />
      <Overview overview={overview} />
      <section className="space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">{t("farms")}</h2>
        <SearchBar
          path="/administration"
          filters={filters}
          placeholder={t("searchFarms")}
          filterLabel={t("allRegions")}
          options={codes.map((code) => [code, tRegions(code)])}
        />
        <FarmTable farms={farms.items} />
        <Pages path="/administration" filters={filters} page={farms} />
      </section>
    </>
  );
}
