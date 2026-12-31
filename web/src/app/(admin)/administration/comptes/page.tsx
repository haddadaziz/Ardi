import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountTable } from "@/components/admin/account-table";
import { Pages } from "@/components/admin/pages";
import { SearchBar } from "@/components/admin/search-bar";
import { PageHeading } from "@/components/page-heading";
import type { ListedAccount, Page } from "@/lib/admin";
import { queryOf, readFilters } from "@/lib/admin";
import type { UserRole } from "@/lib/api";
import { readAsUser, requireAdmin } from "@/lib/session";

const roles: UserRole[] = ["MANAGER", "TECHNICIAN", "ADMIN"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  return { title: t("accounts") };
}

export default async function AdminAccountsPage({
  searchParams,
}: PageProps<"/administration/comptes">) {
  await requireAdmin();
  const filters = readFilters(await searchParams, roles);
  const [accounts, t, tRoles] = await Promise.all([
    readAsUser<Page<ListedAccount>>(
      `/admin/accounts?${queryOf(filters, "role")}`,
    ),
    getTranslations("Admin"),
    getTranslations("Account.roles"),
  ]);
  return (
    <>
      <PageHeading title={t("accounts")} subtitle={t("accountsSubtitle")} />
      <SearchBar
        path="/administration/comptes"
        filters={filters}
        placeholder={t("searchAccounts")}
        filterLabel={t("allRoles")}
        options={roles.map((role) => [role, tRoles(role)])}
      />
      <AccountTable accounts={accounts.items} />
      <Pages path="/administration/comptes" filters={filters} page={accounts} />
    </>
  );
}
