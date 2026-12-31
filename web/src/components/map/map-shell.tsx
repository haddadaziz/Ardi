"use client";

import dynamic from "next/dynamic";
import { useParams, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  type ReactNode,
  useCallback,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { AccountMenu } from "@/components/account-menu";
import { boundsOf } from "@/components/farm/regions";
import { Logo } from "@/components/logo";
import { MainNav } from "@/components/main-nav";
import { WeatherChip } from "@/components/weather/weather-chip";
import type {
  ActiveCrop,
  Building,
  Crop,
  Farm,
  Herd,
  HerdHealth,
  Parcel,
  Position,
  StockItem,
  Task,
  User,
  Weather,
} from "@/lib/api";
import { type Bounds, cornersOf, labelPointOf } from "@/lib/geometry";
import { reduceDraft } from "./draft";
import type { FarmMapHandle } from "./farm-map";
import type { Colours } from "./map-scene";
import { MapContext, type Place, type Placing } from "./map-context";
import { useMyPosition } from "./use-my-position";
import { usePanelScroll } from "./use-panel-scroll";

/** Loaded apart: the other pages do without the code of the map. */
const FarmMap = dynamic(() => import("./farm-map"), { ssr: false });

type MapShellProps = {
  user: User;
  farm: Farm;
  parcels: Parcel[];
  crops: Crop[];
  buildings: Building[];
  herds: Herd[];
  health: HerdHealth[];
  stock: StockItem[];
  tasks: Task[];
  weather: Promise<Weather | null>;
  esriKey: string;
  children: ReactNode;
};

/** The map stays from one page to the next. The address tells which parcel is open. */
export function MapShell({
  user,
  farm,
  parcels,
  crops,
  buildings,
  herds,
  health,
  stock,
  tasks,
  weather,
  esriKey,
  children,
}: MapShellProps) {
  const t = useTranslations("Map");
  const router = useRouter();
  const params = useParams<{
    id?: string;
    buildingId?: string;
    herdId?: string;
  }>();
  const [draft, changeDraft] = useReducer(reduceDraft, null);
  const [pointedId, point] = useState<string | null>(null);
  const [preview, previewCrop] = useState<ActiveCrop | null>(null);
  const [colours, colourBy] = useState<Colours>(null);
  const [place, showPlace] = useState<Place | null>(null);
  // A task shows its parcel, always from above: only the map matters there.
  const selectedId = params.id ?? place?.parcelId ?? null;
  const [placing, setPlacing] = useState<Placing | null>(null);
  const { here, startLocating, stopLocating } = useMyPosition();
  const map = useRef<FarmMapHandle>(null);
  const panel = useRef<HTMLElement>(null);
  usePanelScroll(panel);

  const goTo = useCallback(
    (target: Position | Bounds) => map.current?.goTo(target),
    [],
  );
  const context = useMemo(
    () => ({
      user,
      farm,
      parcels,
      crops,
      buildings,
      herds,
      health,
      stock,
      tasks,
      weather,
      placing,
      setPlacing,
      draft,
      changeDraft,
      previewCrop,
      pointedId,
      point,
      showPlace,
      goTo,
      here,
      startLocating,
      stopLocating,
      esriKey,
    }),
    [
      user,
      farm,
      parcels,
      crops,
      buildings,
      herds,
      health,
      stock,
      tasks,
      weather,
      placing,
      draft,
      pointedId,
      goTo,
      here,
      startLocating,
      stopLocating,
      esriKey,
    ],
  );
  // An archived parcel only comes back on the map while its page is open.
  const shown = useMemo(
    () =>
      parcels
        .filter(({ id, isArchived }) => !isArchived || id === selectedId)
        .map((parcel) =>
          preview && parcel.id === selectedId
            ? { ...parcel, crop: preview }
            : parcel,
        ),
    [parcels, selectedId, preview],
  );
  // The page of a building, a herd or a task shows where it is.
  const herd = herds.find(({ id }) => id === (params.herdId ?? place?.herdId));
  const building = buildings.find(
    ({ id }) => id === (params.buildingId ?? herd?.buildingId),
  );
  const pasture = parcels.find(({ id }) => id === herd?.grazing?.parcelId);
  const focus: Position | null = pasture
    ? labelPointOf(cornersOf(pasture.polygon))
    : building
      ? [building.longitude, building.latitude]
      : null;
  // The pin of the building that moves replaces the one at its old place.
  const pins = useMemo(
    () =>
      placing
        ? buildings.filter(({ id }) => id !== params.buildingId)
        : buildings,
    [buildings, placing, params.buildingId],
  );
  const home = useMemo(() => boundsOf(farm.region), [farm.region]);

  return (
    <MapContext value={context}>
      <main className="map-page relative isolate h-dvh overflow-hidden">
        <h1 className="sr-only">{t("title")}</h1>
        <div className="absolute inset-0 -z-10">
          <FarmMap
            ref={map}
            panel={panel}
            esriKey={esriKey}
            home={home}
            outline={farm.outline}
            here={here}
            parcels={shown}
            buildings={pins}
            herds={herds}
            selectedBuildingId={building?.id ?? null}
            onSelectBuilding={(id) => router.push(`/elevage/batiments/${id}`)}
            focus={focus}
            placing={placing}
            onPlace={(at) => setPlacing({ at })}
            selectedId={selectedId}
            isFlat={!params.id}
            draft={draft}
            onDraft={changeDraft}
            pointedId={pointedId}
            onPoint={point}
            colours={colours}
            onColour={colourBy}
            onSelect={(id) => router.push(`/parcelles/${id}`)}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-linear-to-b from-ground/70 to-transparent p-4 pb-8 lg:hidden">
          <Logo className="h-9 origin-top-left scale-90" />
        </div>
        <MainNav user={user} tasks={tasks} stock={stock} />
        <div className="absolute end-4 top-4 z-3 flex items-center gap-2 lg:end-5 lg:top-5">
          <WeatherChip />
          <AccountMenu user={user} />
        </div>
        <section
          ref={panel}
          className="map-panel absolute z-2 flex flex-col border border-line bg-ground"
        >
          {children}
        </section>
      </main>
    </MapContext>
  );
}
