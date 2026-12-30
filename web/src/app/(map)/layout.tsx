import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MapShell } from "@/components/map/map-shell";
import type {
  Building,
  Crop,
  Farm,
  Herd,
  Parcel,
  StockItem,
  Task,
} from "@/lib/api";
import { readAsUser, requireMember } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Map");
  return { title: t("title") };
}

export default async function MapLayout({ children }: LayoutProps<"/">) {
  const user = await requireMember();
  const [farm, parcels, crops, buildings, herds, stock, tasks] =
    await Promise.all([
      readAsUser<Farm>("/farms/mine"),
      readAsUser<Parcel[]>("/parcels"),
      readAsUser<Crop[]>("/crops"),
      readAsUser<Building[]>("/buildings"),
      readAsUser<Herd[]>("/herds"),
      readAsUser<StockItem[]>("/stock/items"),
      readAsUser<Task[]>("/tasks"),
    ]);

  return (
    <MapShell
      user={user}
      farm={farm}
      parcels={parcels}
      crops={crops}
      buildings={buildings}
      herds={herds}
      stock={stock}
      tasks={tasks}
      // Read when the page is shown, so that the same build runs everywhere.
      esriKey={process.env.ESRI_API_KEY?.trim() ?? ""}
    >
      {children}
    </MapShell>
  );
}
