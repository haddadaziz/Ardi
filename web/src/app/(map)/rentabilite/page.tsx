import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ProfitabilityPanel } from "@/components/analytics/profitability-panel";
import type { Profitability } from "@/lib/api";
import { readAsUser, requireMember } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Profitability");
  return { title: t("title") };
}

/** For the manager only: the API refuses the others too. */
export default async function ProfitabilityPage({
  searchParams,
}: PageProps<"/rentabilite">) {
  const { role } = await requireMember();
  if (role !== "MANAGER") redirect("/");
  const { campagne } = await searchParams;
  // Anything else in the address opens the current year.
  const season = /^\d{4}-\d{4}$/.test(String(campagne)) ? campagne : null;
  return (
    <ProfitabilityPanel
      result={await readAsUser<Profitability>(
        `/analytics/profitability${season ? `?season=${season}` : ""}`,
      )}
    />
  );
}
