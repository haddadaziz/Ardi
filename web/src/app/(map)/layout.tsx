import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MapShell } from "@/components/map/map-shell";
import type {
  Building,
  Crop,
  Farm,
  Herd,
  HerdHealth,
  Parcel,
  StockItem,
  Task,
  Weather,
} from "@/lib/api";
import { callAsUser, readAsUser, requireMember } from "@/lib/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Map");
  const tApp = await getTranslations("App");
  // A plain title would drop the name of Ardi from the pages below.
  return {
    title: { default: t("title"), template: `%s · ${tApp("name")}` },
  };
}

export default async function MapLayout({ children }: LayoutProps<"/">) {
  const user = await requireMember();
  // Not awaited: the map does not wait for a service outside of Ardi, nor needs it.
  const weather = callAsUser<Weather>("/weather").then((result) =>
    result.ok ? result.data : null,
  );
  const [farm, parcels, crops, buildings, herds, health, stock, tasks] =
    await Promise.all([
      readAsUser<Farm>("/farms/mine"),
      readAsUser<Parcel[]>("/parcels"),
      readAsUser<Crop[]>("/crops"),
      readAsUser<Building[]>("/buildings"),
      readAsUser<Herd[]>("/herds"),
      readAsUser<HerdHealth[]>("/animal-health"),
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
      health={health}
      stock={stock}
      tasks={tasks}
      weather={weather}
      // Read when the page is shown, so that the same build runs everywhere.
      esriKey={process.env.ESRI_API_KEY?.trim() ?? ""}
    >
      {children}
    </MapShell>
  );
}
