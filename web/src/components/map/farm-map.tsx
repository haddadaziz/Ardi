"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useFormatter, useTranslations } from "next-intl";
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Building, Herd, Parcel, Polygon, Position } from "@/lib/api";
import { type Bounds, findProblem } from "@/lib/geometry";
import { useCropName } from "@/components/parcels/use-crop-name";
import type { Draft, DraftAction } from "./draft";
import { MapControls } from "./map-controls";
import { type Colours, MapScene } from "./map-scene";
import type { Placing } from "./map-context";
import type { MyPosition } from "./use-my-position";
import { useViewMode } from "./use-view-mode";

export type FarmMapHandle = { goTo: (target: Position | Bounds) => void };

type FarmMapProps = {
  ref: RefObject<FarmMapHandle | null>;
  /** The panel that covers a side of the map. */
  panel: RefObject<HTMLElement | null>;
  esriKey: string;
  home: Bounds;
  /** The whole farm, once its manager has drawn it. */
  outline: Polygon | null;
  here: MyPosition | null;
  parcels: Parcel[];
  buildings: Building[];
  herds: Herd[];
  selectedBuildingId: string | null;
  onSelectBuilding: (id: string) => void;
  /** Where the camera goes when no parcel is open. */
  focus: Position | null;
  placing: Placing | null;
  onPlace: (position: Position) => void;
  selectedId: string | null;
  /** No 3D on this page. */
  isFlat: boolean;
  draft: Draft | null;
  onDraft: (action: DraftAction) => void;
  pointedId: string | null;
  onPoint: (id: string | null) => void;
  onSelect: (id: string) => void;
  colours: Colours;
  onColour: (colours: Colours) => void;
};

/** Gives the state of the page to the scene, which moves from one to the next. */
export default function FarmMap(props: FarmMapProps) {
  const { ref, panel, parcels, selectedId, draft, pointedId, esriKey } = props;
  const { outline, here, buildings, herds, placing, focus } = props;
  const hasSoil = parcels.some(({ soil }) => soil !== null);
  const canColour = parcels.length > 0 && draft === null && placing === null;
  const colours =
    canColour && (props.colours !== "soil" || hasSoil) ? props.colours : null;
  const t = useTranslations("Map");
  const tDraw = useTranslations("Draw");
  const tParcels = useTranslations("Parcels");
  const tSoil = useTranslations("Soil");
  const tHealth = useTranslations("Health");
  const tLivestock = useTranslations("Livestock");
  const format = useFormatter();
  const cropName = useCropName();
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<MapScene | null>(null);
  const { isChosen, set3D, giveUp3D, ...mode } = useViewMode();
  const is3D = mode.is3D && !props.isFlat;
  const [notice, setNotice] = useState<
    "noKey" | "keyRefused" | "slow" | "unavailable" | null
  >(esriKey ? null : "noKey");

  // The scene lives longer than the functions it was created with.
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  const createScene = useEffectEvent((element: HTMLElement) => {
    try {
      return new MapScene(element, {
        esriKey,
        home: props.home,
        labels: {
          map: t("canvas"),
          corner: (number) => tDraw("corner", { number }),
          middle: (number) => tDraw("middle", { number }),
          here: tDraw("here"),
          found: tDraw("found"),
          building: tLivestock("newPin"),
        },
        onSelect: (id) => latest.current.onSelect(id),
        onPoint: (id) => latest.current.onPoint(id),
        onSelectBuilding: (id) => latest.current.onSelectBuilding(id),
        onPlace: (position) => latest.current.onPlace(position),
        onDraft: (action) => latest.current.onDraft(action),
        onImageryFailed: () => setNotice("keyRefused"),
        onSlow: () => {
          giveUp3D();
          setNotice("slow");
        },
      });
    } catch (error) {
      console.error("Map unavailable", error);
      setNotice("unavailable");
      return null;
    }
  });

  useEffect(() => {
    const created = createScene(container.current!);
    scene.current = created;
    return () => {
      created?.destroy();
      scene.current = null;
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({ goTo: (target) => scene.current?.goTo(target) }),
    [],
  );

  // Measured, because the panel grows and shrinks with its content.
  useEffect(() => {
    const [map, side] = [container.current!, panel.current!];
    const measure = () => {
      const [whole, covered] = [
        map.getBoundingClientRect(),
        side.getBoundingClientRect(),
      ];
      const isSheet = covered.width > whole.width * 0.8;
      const isAtEnd =
        covered.left + covered.width / 2 > whole.left + whole.width / 2;
      scene.current?.setPadding({
        top: isSheet ? 72 : 24,
        bottom: isSheet
          ? Math.min(whole.bottom - covered.top, whole.height * 0.7)
          : 24,
        left: isSheet || isAtEnd ? 16 : covered.right - whole.left,
        right: isSheet || !isAtEnd ? 16 : whole.right - covered.left,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(side);
    observer.observe(map);
    return () => observer.disconnect();
  }, [panel]);

  const labels = useMemo(
    () =>
      new Map(
        parcels.map(({ id, name, crop, areaHectares, soil, health }) => {
          if (colours === "health") {
            const { level, issues } = health;
            const detail = issues.join(", ") || tHealth(`levels.${level}`);
            return [id, { name, detail }];
          }
          if (colours === "soil") {
            const detail = soil
              ? tSoil("onMap", { level: tSoil(`levels.${soil.level}`) })
              : tSoil("notAnalysed");
            return [id, { name, detail }];
          }
          const area = format.number(areaHectares, {
            maximumFractionDigits: 1,
          });
          const land = crop
            ? tParcels("cropAndArea", { crop: cropName(crop.code), area })
            : tParcels("area", { area });
          const grazing = herds
            .filter(({ grazing }) => grazing?.parcelId === id)
            .reduce((sum, { headcount }) => sum + headcount, 0);
          const detail =
            grazing > 0
              ? `${land} · ${tLivestock("animals", { count: grazing })}`
              : land;
          return [id, { name, detail }];
        }),
      ),
    [
      parcels,
      herds,
      colours,
      format,
      tParcels,
      tSoil,
      tHealth,
      tLivestock,
      cropName,
    ],
  );
  const pins = useMemo(
    () =>
      buildings.map(
        ({ id, name, longitude, latitude, headcount, capacity }) => ({
          id,
          name,
          at: [longitude, latitude] as Position,
          count: format.number(headcount),
          detail: tLivestock("occupancy", { headcount, capacity }),
          isFull: headcount > capacity,
        }),
      ),
    [buildings, format, tLivestock],
  );
  // Before the parcels and the views, which are framed by the farm.
  useEffect(() => scene.current?.setFarm(outline), [outline]);
  useEffect(() => scene.current?.setHere(here), [here]);
  useEffect(
    () => scene.current?.setParcels(parcels, labels),
    [parcels, labels],
  );

  useEffect(
    () => scene.current?.setBuildings(pins, props.selectedBuildingId),
    [pins, props.selectedBuildingId],
  );

  useEffect(() => scene.current?.setColours(colours), [colours]);

  const selected = parcels.find(({ id }) => id === selectedId);
  const [longitude, latitude] = focus ?? [];
  useEffect(() => {
    const place: Position | null =
      longitude !== undefined && latitude !== undefined
        ? [longitude, latitude]
        : null;
    scene.current?.show(selectedId, is3D, isChosen, place);
  }, [selectedId, is3D, isChosen, longitude, latitude]);
  // Saved again with another outline or another crop: the same page shows it anew.
  const outlineKey = selected && JSON.stringify(selected.polygon);
  const cropKey = selected && JSON.stringify(selected.crop);
  const shown = useRef({ selectedId, outlineKey, cropKey });
  useEffect(() => {
    const before = shown.current;
    shown.current = { selectedId, outlineKey, cropKey };
    if (before.selectedId !== selectedId) return;
    if (before.outlineKey !== outlineKey) scene.current?.refresh();
    // Only planted again: there is nowhere to fly to.
    else if (before.cropKey !== cropKey) scene.current?.refresh(300);
  }, [selectedId, outlineKey, cropKey]);

  useEffect(() => scene.current?.setPointed(pointedId), [pointedId]);

  useEffect(() => {
    const hasProblem =
      draft !== null && findProblem(draft.corners, draft.isClosed) !== null;
    scene.current?.setDraft(draft, hasProblem);
  }, [draft]);

  useEffect(() => scene.current?.setPlacing(placing), [placing]);

  return (
    <>
      <div ref={container} dir="ltr" className="farm-map size-full" />
      <MapControls
        notice={notice}
        onCloseNotice={() => setNotice(null)}
        hasImagery={Boolean(esriKey)}
        canTilt={selected !== undefined && !props.isFlat && draft === null}
        canColour={canColour}
        hasSoil={hasSoil}
        colours={colours}
        onColour={props.onColour}
        is3D={is3D}
        onTilt={() => {
          setNotice(null);
          set3D(!is3D);
        }}
        onZoom={(steps) => scene.current?.zoomBy(steps)}
      />
    </>
  );
}
