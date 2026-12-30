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
import type { ActiveCrop, Crop, Farm, Parcel, Position, User } from "@/lib/api";
import type { Bounds } from "@/lib/geometry";
import { reduceDraft } from "./draft";
import type { FarmMapHandle } from "./farm-map";
import { MapContext } from "./map-context";
import { useMyPosition } from "./use-my-position";

/** Loaded apart: the other pages do without the code of the map. */
const FarmMap = dynamic(() => import("./farm-map"), { ssr: false });

type MapShellProps = {
  user: User;
  farm: Farm;
  parcels: Parcel[];
  crops: Crop[];
  esriKey: string;
  children: ReactNode;
};

/** The map stays from one page to the next. The address tells which parcel is open. */
export function MapShell({
  user,
  farm,
  parcels,
  crops,
  esriKey,
  children,
}: MapShellProps) {
  const t = useTranslations("Map");
  const router = useRouter();
  const { id: selectedId = null } = useParams<{ id?: string }>();
  const [draft, changeDraft] = useReducer(reduceDraft, null);
  const [pointedId, point] = useState<string | null>(null);
  const [preview, previewCrop] = useState<ActiveCrop | null>(null);
  const [isSoilShown, showSoil] = useState(false);
  const { here, startLocating, stopLocating } = useMyPosition();
  const map = useRef<FarmMapHandle>(null);
  const panel = useRef<HTMLElement>(null);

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
      draft,
      changeDraft,
      previewCrop,
      pointedId,
      point,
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
            selectedId={selectedId}
            draft={draft}
            onDraft={changeDraft}
            pointedId={pointedId}
            onPoint={point}
            isSoilShown={isSoilShown}
            onShowSoil={showSoil}
            onSelect={(id) => router.push(`/parcelles/${id}`)}
          />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between bg-linear-to-b from-ground/70 to-transparent p-4 pb-8 lg:hidden">
          <Logo className="h-9 origin-top-left scale-90" />
        </div>
        <MainNav />
        <div className="absolute end-4 top-4 z-3 lg:end-5 lg:top-5">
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
