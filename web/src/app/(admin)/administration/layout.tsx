import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AccountMenu } from "@/components/account-menu";
import { AdminNav } from "@/components/admin/admin-nav";
import { Logo } from "@/components/logo";
import { requireAdmin } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Admin");
  const tApp = await getTranslations("App");
  // A plain title would drop the name of Ardi from the pages below.
  return {
    title: { default: t("title"), template: `%s · ${tApp("name")}` },
  };
}

export default async function AdminLayout({
  children,
}: LayoutProps<"/administration">) {
  const user = await requireAdmin();
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 px-4 pt-4 pb-12 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <Logo className="h-11" />
        <AdminNav />
        <div className="ms-auto">
          <AccountMenu user={user} />
        </div>
      </header>
      <main className="animate-rise space-y-6">{children}</main>
    </div>
  );
}
