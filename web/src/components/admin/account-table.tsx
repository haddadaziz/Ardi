import { useTranslations } from "next-intl";
import Link from "next/link";
import type { ListedAccount, SupervisedAccount } from "@/lib/admin";
import { Table, useDates } from "./parts";

type AccountTableProps = {
  accounts: (SupervisedAccount & Partial<Pick<ListedAccount, "farm">>)[];
  /** Not on the page of a farm, where everyone has the same one. */
  hasFarm?: boolean;
};

export function AccountTable({ accounts, hasFarm = true }: AccountTableProps) {
  const t = useTranslations("Admin");
  const tRoles = useTranslations("Account.roles");
  const { showDay, showVisit } = useDates();
  return (
    <Table
      caption={t("accounts")}
      empty={t("noAccount")}
      columns={[
        { label: t("person") },
        { label: t("role"), isWide: true },
        ...(hasFarm ? [{ label: t("farm"), isWide: true }] : []),
        { label: t("createdOn"), isWide: true },
        { label: t("lastVisit") },
      ]}
      rows={accounts.map((account) => ({
        key: account.id,
        cells: [
          <div key="name" className="min-w-0">
            <p className="font-semibold wrap-anywhere">{account.fullName}</p>
            <p className="text-sm wrap-anywhere text-muted">{account.email}</p>
            <p className="text-sm text-muted md:hidden">
              {tRoles(account.role)}
              {account.farm && ` · ${account.farm.name}`}
            </p>
            {!account.isEmailVerified && (
              <p className="text-sm text-alert">{t("notVerified")}</p>
            )}
          </div>,
          tRoles(account.role),
          ...(hasFarm
            ? [
                account.farm ? (
                  <Link
                    key="farm"
                    href={`/administration/exploitations/${account.farm.id}`}
                    className="inline-flex min-h-11 items-center wrap-anywhere underline-offset-4 hover:underline"
                  >
                    {account.farm.name}
                  </Link>
                ) : (
                  "—"
                ),
              ]
            : []),
          showDay(account.createdAt),
          showVisit(account.lastSeenAt),
        ],
      }))}
    />
  );
}
