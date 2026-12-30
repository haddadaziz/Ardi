import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MapShell } from "@/components/map/map-shell";
import type { Crop, Farm, Parcel } from "@/lib/api";
import { readAsUser, requireMember } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Map");
  return { title: t("title") };
}

export default async function MapLayout({ children }: LayoutProps<"/">) {
  const user = await requireMember();
  const [farm, parcels, crops] = await Promise.all([
    readAsUser<Farm>("/farms/mine"),
    readAsUser<Parcel[]>("/parcels"),
    readAsUser<Crop[]>("/crops"),
  ]);

  return (
    <MapShell
      user={user}
      farm={farm}
      parcels={parcels}
      crops={crops}
      // Read when the page is shown, so that the same build runs everywhere.
      esriKey={process.env.ESRI_API_KEY?.trim() ?? ""}
    >
      {children}
    </MapShell>
  );
}
