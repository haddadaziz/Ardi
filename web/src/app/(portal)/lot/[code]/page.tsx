import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { PublicLotView } from "@/components/traceability/public-lot-view";
import { readPublicLot } from "@/lib/public-lots";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("PublicLot");
  // For the people who hold the product, not for the search engines.
  return { title: t("title"), robots: { index: false, follow: false } };
}

/** Opened by the QR code of a lot, without an account. */
export default async function PublicLotPage({
  params,
}: PageProps<"/lot/[code]">) {
  const lot = await readPublicLot((await params).code);
  if (!lot) notFound();
  return <PublicLotView lot={lot} />;
}
