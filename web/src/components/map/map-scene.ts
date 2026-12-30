import {
  type ExpressionSpecification,
  type GeoJSONSource,
  Map as MapLibreMap,
  Marker,
  type PaddingOptions,
  type RasterDEMSourceSpecification,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import type { Parcel, Polygon, Position } from "@/lib/api";
import {
  type Bounds,
  boundsOfPoints,
  centerOfBounds,
  cornersOf,
  longestSideAngle,
  metresPerDegree,
  toMetres,
} from "@/lib/geometry";
import { type BuildingPin, BuildingPins } from "./building-pins";
import type { Draft, DraftAction } from "./draft";
import type { Placing } from "./map-context";
import { OutlineEditor, type OutlineLabels } from "./outline-editor";
import { ParcelLabels } from "./parcel-labels";
import { PlaceNames } from "./place-names";
import type { PlantLayer } from "./plants";
import type { MyPosition } from "./use-my-position";

setWorkerUrl(
  new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href,
);

/** Satellite photos of Esri. A place without photo answers 404 instead of a grey tile. */
const imageryUrl = (key: string) =>
  `https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false&token=${encodeURIComponent(key)}`;

/** Open elevation data (SRTM and others), published by the AWS Open Data program. */
const RELIEF_URL =
  "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";

const LIME = "#c8f169";
const GROUND = "#0f1712";
const INK = "#f1f5ee";
const ALERT = "#ffb38a";

const PITCH = 58;
const FLIGHT = 2_600;
/** After this time, the plants grow even if some tiles are still missing. */
const TILES_TIMEOUT = 3_500;
/** Slower than this between two images, the 3D view is not pleasant. */
const SLOW_FRAME = 90;

export type SceneOptions = {
  esriKey: string;
  /** What to show while the farm has neither outline nor parcel. */
  home: Bounds;
  labels: OutlineLabels & { building: string };
  onSelect: (id: string) => void;
  onSelectBuilding: (id: string) => void;
  /** The building being placed goes there. */
  onPlace: (position: Position) => void;
  onPoint: (id: string | null) => void;
  onDraft: (action: DraftAction) => void;
  onImageryFailed: () => void;
  onSlow: () => void;
};

/** What the colours of the parcels tell, if anything. */
export type Colours = "soil" | "health" | null;

export type ParcelLabel = { name: string; detail: string };

type View = { center: Position; zoom: number; bearing: number; pitch: number };

/**
 * The map itself, apart from React: the page tells what to show, and the scene moves
 * the camera, the relief and the plants from one state to the next.
 */
export class MapScene {
  private readonly map: MapLibreMap;
  private readonly labels: ParcelLabels;
  private readonly buildings: BuildingPins;
  private readonly editor: OutlineEditor;
  private readonly placeNames: PlaceNames;
  private readonly herePin: Marker;
  private readonly foundPin: Marker;
  private readonly newPin: Marker;
  private readonly options: SceneOptions;
  private readonly isStill = matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  private waiting: (() => void)[] | null = [];

  private farm: Polygon | null = null;
  private parcels: Parcel[] = [];
  private selectedId: string | null = null;
  private pointedId: string | null = null;
  private is3D = false;
  private drawing: Draft["target"] | null = null;
  private isPlacing = false;
  /** A building, or the pasture of a herd. */
  private focus: Position | null = null;
  private isChosenView = false;
  private padding: PaddingOptions = { top: 0, right: 0, bottom: 0, left: 0 };
  private hasSettledView = false;
  private plants: PlantLayer | null = null;
  /** Cancels what was planned for the previous parcel. */
  private visit = new AbortController();

  constructor(container: HTMLElement, options: SceneOptions) {
    this.options = options;
    const isPhone = matchMedia("(pointer: coarse)").matches;
    this.map = new MapLibreMap({
      container,
      style: createStyle(options.esriKey),
      bounds: options.home,
      attributionControl: false,
      maxPitch: 70,
      minZoom: 4,
      maxZoom: 20,
      // Sharper than this costs a phone more than it shows.
      pixelRatio: Math.min(window.devicePixelRatio, 2),
      canvasContextAttributes: { antialias: !isPhone },
      locale: { "Map.Title": options.labels.map },
    });
    this.map.touchZoomRotate.enable();
    this.buildings = new BuildingPins(this.map, options.onSelectBuilding);
    this.labels = new ParcelLabels(
      this.map,
      options.onSelect,
      options.onPoint,
      () => this.buildings.boxes(),
    );
    this.editor = new OutlineEditor(this.map, options.labels, options.onDraft);
    this.placeNames = new PlaceNames(this.map, options.esriKey, "around");
    this.herePin = createPin("here-pin", options.labels.here);
    this.foundPin = createPin("found-pin", options.labels.found);
    this.newPin = createPin("new-pin", options.labels.building, true);
    this.newPin.on("dragend", () => {
      const { lng, lat } = this.newPin.getLngLat();
      options.onPlace([lng, lat]);
    });
    this.map.on("click", ({ lngLat }) => {
      if (this.isPlacing) options.onPlace([lngLat.lng, lngLat.lat]);
    });

    this.map.on("style.load", () => {
      this.waiting?.forEach((run) => run());
      this.waiting = null;
    });
    this.listenToParcels();
    this.watchImagery();
  }

  destroy() {
    this.visit.abort();
    this.placeNames.destroy();
    this.editor.destroy();
    this.labels.destroy();
    this.buildings.destroy();
    this.map.remove();
  }

  /** The panels cover a part of the map: the parcels are centered in the rest. */
  setPadding(padding: PaddingOptions) {
    const hasChanged = (["top", "right", "bottom", "left"] as const).some(
      (side) => Math.abs((padding[side] ?? 0) - (this.padding[side] ?? 0)) > 8,
    );
    if (!hasChanged) return;
    this.padding = padding;
    this.whenReady(() => {
      if (this.hasSettledView && !this.isDrawing) this.goToView(700);
    });
  }

  setFarm(outline: Polygon | null) {
    this.farm = outline;
    this.whenReady(() => {
      this.source("farm").setData(outline ?? EMPTY);
      this.paintStates();
      if (this.hasSettledView && !this.isDrawing && !this.selected)
        this.goToView();
    });
  }

  /** Follows the person who walks around the field. */
  setHere(here: MyPosition | null) {
    if (here) this.herePin.setLngLat(here.at).addTo(this.map);
    else this.herePin.remove();
  }

  setParcels(parcels: Parcel[], labels: Map<string, ParcelLabel>) {
    this.parcels = parcels;
    this.whenReady(() => {
      this.source("parcels").setData({
        type: "FeatureCollection",
        features: parcels.map(({ id, polygon, soil, health }) => ({
          type: "Feature",
          properties: { id, soil: soil?.level ?? null, health: health.level },
          geometry: polygon,
        })),
      });
      this.labels.show(parcels, labels);
      this.paintStates();
    });
  }

  setBuildings(pins: BuildingPin[], selectedId: string | null) {
    this.whenReady(() => {
      this.buildings.show(pins, selectedId);
      this.labels.requestFit();
    });
  }

  /** While a building is placed, a touch on the map moves it. */
  setPlacing(placing: Placing | null) {
    this.whenReady(() => {
      const hasChanged = this.isPlacing !== (placing !== null);
      if (placing?.at) this.newPin.setLngLat(placing.at).addTo(this.map);
      else this.newPin.remove();
      if (!hasChanged) return;
      this.isPlacing = placing !== null;
      this.labels.setMuted(this.isDrawing);
      void this.placeNames.show(this.isDrawing);
      this.map.getCanvas().style.cursor = this.isPlacing ? "crosshair" : "";
      this.paintStates();
      this.leave();
      if (!placing) {
        this.foundPin.remove();
        if (this.hasSettledView) this.goToView();
        return;
      }
      const view = placing.at ? this.closeTo(placing.at) : this.overview();
      if (this.hasSettledView) this.fly(view, 900);
      else this.map.jumpTo({ ...view, padding: this.padding });
      this.hasSettledView = true;
    });
  }

  /** Colours each parcel by the state of its soil, by its health, or not. */
  setColours(colours: Colours) {
    this.whenReady(() => {
      const [color, opacity] = colours
        ? [levelColor(colours), levelOpacity(colours)]
        : [FILL_COLOR, FILL_OPACITY];
      this.map.setPaintProperty("parcels-fill", "fill-color", color);
      this.map.setPaintProperty("parcels-fill", "fill-opacity", opacity);
    });
  }

  /** Opens a parcel, or the whole farm, from above or in 3D. */
  show(
    selectedId: string | null,
    is3D: boolean,
    isChosenView: boolean,
    focus: Position | null,
  ) {
    this.whenReady(() => {
      const isFirst = !this.hasSettledView;
      const isSame =
        this.selectedId === selectedId &&
        this.is3D === is3D &&
        String(this.focus) === String(focus);
      if (isSame && !isFirst) return;
      this.selectedId = selectedId;
      this.is3D = is3D;
      this.isChosenView = isChosenView;
      this.focus = focus;
      this.paintStates();
      this.leave();
      if (this.isDrawing) return;

      // The first page opens on the farm, then flies to its parcel.
      if (isFirst)
        this.map.jumpTo({ ...this.overview(), padding: this.padding });
      this.hasSettledView = true;
      if (selectedId || focus || !isFirst) this.goToView();
    });
  }

  /** The parcel changed on the same page: a new outline, or another crop. */
  refresh(duration?: number) {
    this.whenReady(() => {
      if (!this.hasSettledView || this.isDrawing) return;
      this.leave();
      this.goToView(duration);
    });
  }

  setPointed(id: string | null) {
    this.pointedId = id;
    this.whenReady(() => this.paintStates());
  }

  setDraft(draft: Draft | null, hasProblem: boolean) {
    this.whenReady(() => {
      const drawing = draft?.target ?? null;
      if (drawing !== this.drawing) {
        this.drawing = drawing;
        this.labels.setMuted(this.isDrawing);
        void this.placeNames.show(this.isDrawing);
        this.paintStates();
        if (!draft) this.foundPin.remove();
        if (draft) this.startDrawing(draft);
        else if (this.hasSettledView) this.goToView();
      }
      this.editor.show(draft, hasProblem);
    });
  }

  zoomBy(steps: number) {
    this.map.easeTo({ zoom: this.map.getZoom() + steps, duration: 300 });
  }

  goTo(target: Position | Bounds) {
    this.whenReady(() => {
      const isBounds = Array.isArray(target[0]);
      const view = isBounds
        ? this.viewOf(target as Bounds)
        : { center: target as Position, zoom: 16.5, bearing: 0, pitch: 0 };
      if (isBounds) this.foundPin.remove();
      else this.foundPin.setLngLat(target as Position).addTo(this.map);
      this.fly({ ...view, zoom: Math.min(view.zoom, 16.5) });
    });
  }

  // ---------------------------------------------------------------- Camera

  private get isDrawing(): boolean {
    return this.drawing !== null || this.isPlacing;
  }

  private get selected(): Parcel | undefined {
    return this.parcels.find(({ id }) => id === this.selectedId);
  }

  private goToView(duration?: number) {
    const parcel = this.selected;
    if (!parcel) {
      const { focus } = this;
      this.fly(focus ? this.closeTo(focus) : this.overview(), duration);
      return;
    }
    const corners = cornersOf(parcel.polygon);
    if (!this.is3D) {
      this.fly(this.viewOf(corners), duration);
      return;
    }
    void this.visit3D(parcel, corners, duration);
  }

  /** Tilts over the relief, then plants the crop and turns slowly around it. */
  private async visit3D(
    parcel: Parcel,
    corners: Position[],
    duration?: number,
  ) {
    this.leave();
    const { signal } = this.visit;
    this.map.setTerrain({ source: "relief", exaggeration: 1 });

    // Rows are seen at an angle: straight on, they look like a wall.
    const side =
      (longestSideAngle(toMetres(corners, corners[0])) * 180) / Math.PI;
    const bearing = nearestTurn(90 - side + 35);
    const view = this.viewOf(corners, bearing, PITCH);
    const plants = parcel.crop && this.loadPlants(corners, parcel.crop);
    const stopMeasuring = this.measureFrames();
    this.fly(view, duration);
    await this.nextEvent("moveend", signal);
    stopMeasuring();
    await Promise.race([this.nextEvent("idle", signal), delay(TILES_TIMEOUT)]);
    const layer = await plants;
    if (signal.aborted) return;

    if (layer) {
      this.plants = layer;
      this.map.addLayer(layer);
      layer.settle();
      const settle = () => layer.settle();
      this.map.on("idle", settle);
      signal.addEventListener("abort", () => this.map.off("idle", settle));
    }
    if (!this.isStill) this.turnAround(signal);
  }

  private async loadPlants(
    corners: Position[],
    crop: NonNullable<Parcel["crop"]>,
  ) {
    try {
      const { PlantLayer } = await import("./plants");
      const isPhone = matchMedia("(pointer: coarse)").matches;
      return new PlantLayer({
        corners,
        crop,
        maxPlants: isPhone ? 1_400 : 4_500,
        isAnimated: !this.isStill,
      });
    } catch (error) {
      // The parcel stays readable without its plants.
      console.error("Plants unavailable", error);
      return null;
    }
  }

  /** A short turn that ends by itself, and at the first touch. */
  private turnAround(signal: AbortSignal) {
    const start = this.map.getBearing();
    const startedAt = performance.now();
    const [length, angle] = [16_000, 38];
    const stop = new AbortController();
    const canvas = this.map.getCanvasContainer();
    for (const type of ["pointerdown", "wheel", "keydown"]) {
      canvas.addEventListener(type, () => stop.abort(), {
        signal: stop.signal,
        passive: true,
      });
    }
    signal.addEventListener("abort", () => stop.abort());

    const turn = (now: number) => {
      if (stop.signal.aborted) return;
      const progress = Math.min(1, (now - startedAt) / length);
      this.map.setBearing(
        start + angle * (0.5 - Math.cos(Math.PI * progress) / 2),
      );
      this.plants?.setWind(Math.sin(Math.PI * progress));
      if (progress < 1) requestAnimationFrame(turn);
      else stop.abort();
    };
    requestAnimationFrame(turn);
  }

  /** Back to a flat map without plants, before going somewhere else. */
  private leave() {
    this.visit.abort();
    this.visit = new AbortController();
    if (this.plants) this.map.removeLayer(this.plants.id);
    this.plants = null;
    if (this.map.getTerrain()) this.map.setTerrain(null);
  }

  private startDrawing(draft: Draft) {
    this.leave();
    if (draft.corners.length > 0) {
      this.fly(this.viewOf(draft.corners), 900);
    } else if (this.farm && this.hasSettledView) {
      this.fly(this.overview(), 900);
    } else if (this.parcels.length > 0 && this.hasSettledView) {
      this.fly({ ...this.currentView(), bearing: 0, pitch: 0 }, 900);
    } else {
      this.map.jumpTo({ ...this.overview(), padding: this.padding });
    }
    this.hasSettledView = true;
  }

  private overview(): View {
    // The parcels too: some farms have a field away from the others.
    const corners = this.parcels.flatMap(({ polygon }) => cornersOf(polygon));
    if (this.farm) corners.push(...cornersOf(this.farm));
    if (corners.length === 0 && this.buildings.places.length > 0) {
      const view = this.viewOf(this.buildings.places);
      return { ...view, zoom: Math.min(view.zoom, 17) };
    }
    return this.viewOf(corners.length > 0 ? corners : this.options.home);
  }

  /** Close enough to recognize a building, with the fields around it. */
  private closeTo(center: Position): View {
    return { center, zoom: 17.5, bearing: 0, pitch: 0 };
  }

  private currentView(): View {
    const { lng, lat } = this.map.getCenter();
    return {
      center: [lng, lat],
      zoom: this.map.getZoom(),
      bearing: this.map.getBearing(),
      pitch: this.map.getPitch(),
    };
  }

  /** The closest view that holds the points in the part of the map left free. */
  private viewOf(points: Position[], bearing = 0, pitch = 0): View {
    const origin = centerOfBounds(boundsOfPoints(points));
    const [perLongitude, perLatitude] = metresPerDegree(origin[1]);
    const angle = (bearing * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    // The ground as the camera sees it: x to its right, y away from it.
    const [[left, near], [right, far]] = boundsOfPoints(
      toMetres(points, origin).map(([x, y]) => [
        x * cos - y * sin,
        x * sin + y * cos,
      ]),
    );
    const [x, y] = [(left + right) / 2, (near + far) / 2];
    const center: Position = [
      origin[0] + (x * cos + y * sin) / perLongitude,
      origin[1] + (y * cos - x * sin) / perLatitude,
    ];

    const { clientWidth, clientHeight } = this.map.getContainer();
    const padding = { top: 0, right: 0, bottom: 0, left: 0, ...this.padding };
    const freeWidth =
      Math.max(120, clientWidth - padding.left - padding.right) * 0.8;
    const freeHeight =
      Math.max(120, clientHeight - padding.top - padding.bottom) * 0.74;
    // The tilt shortens the depth of the field on the screen.
    const depth = (far - near) * Math.cos((pitch * Math.PI) / 180);
    const metresPerPixel = Math.max(
      (right - left) / freeWidth,
      depth / freeHeight,
      0.05,
    );
    const zoom = Math.log2((perLongitude * 360) / 512 / metresPerPixel);
    // Tilted, the near side looks larger than the center.
    return {
      center,
      zoom: Math.min(zoom - (pitch > 0 ? 0.15 : 0), 18.5),
      bearing,
      pitch,
    };
  }

  private fly(view: View, duration = FLIGHT) {
    const target = { ...view, padding: this.padding };
    if (this.isStill) {
      this.map.jumpTo(target);
      return;
    }
    // Far away, the camera goes up before it comes down.
    const isFar = Math.abs(view.zoom - this.map.getZoom()) > 4;
    if (isFar)
      this.map.flyTo({
        ...target,
        duration: Math.max(duration, 3_200),
        curve: 1.3,
      });
    else this.map.easeTo({ ...target, duration, easing: easeInOut });
  }

  /** Falls back to the view from above when the device cannot follow. */
  private measureFrames(): () => void {
    if (this.isChosenView || this.isStill) return () => {};
    const frames: number[] = [];
    let last = performance.now();
    const onRender = () => {
      const now = performance.now();
      frames.push(now - last);
      last = now;
    };
    this.map.on("render", onRender);
    return () => {
      this.map.off("render", onRender);
      const median = frames.toSorted((a, b) => a - b)[
        Math.floor(frames.length / 2)
      ];
      const isVisible = document.visibilityState === "visible";
      if (isVisible && frames.length > 5 && median > SLOW_FRAME)
        this.options.onSlow();
    };
  }

  // --------------------------------------------------------------- Parcels

  private listenToParcels() {
    const idOf = ({
      features,
    }: {
      features?: { properties: { id?: string } }[];
    }) => features?.[0]?.properties.id ?? null;

    this.map.on("click", "parcels-fill", (event) => {
      const id = idOf(event);
      if (id && !this.isDrawing) this.options.onSelect(id);
    });
    this.map.on("mousemove", "parcels-fill", (event) => {
      if (this.isDrawing) return;
      const id = idOf(event);
      if (id !== this.pointedId) this.options.onPoint(id);
      this.map.getCanvas().style.cursor = "pointer";
    });
    this.map.on("mouseleave", "parcels-fill", () => {
      if (this.isDrawing) return;
      this.options.onPoint(null);
      this.map.getCanvas().style.cursor = "";
    });
  }

  private paintStates() {
    for (const { id } of this.parcels) {
      this.map.setFeatureState(
        { source: "parcels", id },
        {
          selected: id === this.selectedId && !this.isDrawing,
          pointed: id === this.pointedId,
          muted: this.isDrawing,
          redrawn: this.isDrawing && id === this.selectedId,
        },
      );
    }
    this.labels.mark(this.selectedId, this.pointedId);

    // The rest of the land gets darker around the open parcel, or around the farm.
    const parcel = this.isDrawing ? undefined : this.selected;
    const isRedrawn = this.drawing === "farm";
    const lit = parcel?.polygon ?? (isRedrawn ? null : this.farm);
    if (lit) {
      this.source("around").setData({
        type: "Polygon",
        coordinates: [WORLD, lit.coordinates[0]],
      });
    }
    this.map.setPaintProperty(
      "around",
      "fill-opacity",
      parcel ? 0.42 : lit ? 0.3 : 0,
    );
    this.map.setPaintProperty(
      "farm-line",
      "line-opacity",
      isRedrawn ? 0 : parcel ? 0.35 : 0.9,
    );
  }

  // ----------------------------------------------------------------- Tiles

  private watchImagery() {
    if (!this.options.esriKey) return;
    let failures = 0;
    let hasWorked = false;
    this.map.on("sourcedata", ({ sourceId, tile }) => {
      if (sourceId === "imagery" && tile) hasWorked = true;
    });
    this.map.on("error", (event) => {
      const { sourceId, error } = event as typeof event & { sourceId?: string };
      if (sourceId !== "imagery") {
        console.error(error);
        return;
      }
      // 404: no photo at this zoom, the one below stays.
      if ((error as { status?: number }).status === 404) return;
      failures += 1;
      if (failures === 3 && !hasWorked) this.options.onImageryFailed();
    });
  }

  private source(id: "farm" | "parcels" | "around") {
    return this.map.getSource(id) as GeoJSONSource;
  }

  private whenReady(run: () => void) {
    if (this.waiting) this.waiting.push(run);
    else run();
  }

  private nextEvent(
    type: "moveend" | "idle",
    signal: AbortSignal,
  ): Promise<void> {
    return new Promise((resolve) => {
      const done = () => {
        this.map.off(type, done);
        resolve();
      };
      if (type === "moveend" && !this.map.isMoving()) return resolve();
      this.map.on(type, done);
      signal.addEventListener("abort", done);
    });
  }
}

function createPin(
  className: string,
  label: string,
  draggable = false,
): Marker {
  const element = document.createElement("div");
  element.className = className;
  element.title = label;
  return new Marker({ element, draggable, anchor: "center" });
}

const WORLD: Position[] = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
];

const delay = (time: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, time));

const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

/** The same direction, or its opposite, whichever keeps the north closer to the top. */
function nearestTurn(bearing: number): number {
  return ((((bearing + 90) % 180) + 180) % 180) - 90;
}

const isState = (name: string): ExpressionSpecification => [
  "boolean",
  ["feature-state", name],
  false,
];

const FILL_COLOR: ExpressionSpecification = [
  "case",
  isState("pointed"),
  LIME,
  INK,
];
const FILL_OPACITY: ExpressionSpecification = [
  "case",
  ["any", isState("selected"), isState("redrawn")],
  0,
  isState("pointed"),
  0.24,
  isState("muted"),
  0.04,
  0.1,
];

/** The same colours as the badges of globals.css. A parcel without analysis stays white. */
const levelColor = (name: string): ExpressionSpecification => [
  "match",
  ["get", name],
  "GOOD",
  "#74c365",
  "WATCH",
  "#f0c04f",
  "POOR",
  "#f2714f",
  INK,
];
const levelOpacity = (name: string): ExpressionSpecification => [
  "case",
  ["==", ["get", name], null],
  0.1,
  isState("pointed"),
  0.75,
  0.58,
];

function createStyle(esriKey: string): StyleSpecification {
  const relief: RasterDEMSourceSpecification = {
    type: "raster-dem",
    tiles: [RELIEF_URL],
    encoding: "terrarium",
    tileSize: 256,
    maxzoom: 14,
  };

  return {
    version: 8,
    sources: {
      relief,
      ...(esriKey
        ? {
            imagery: {
              type: "raster" as const,
              tiles: [imageryUrl(esriKey)],
              tileSize: 256,
              maxzoom: 19,
            },
          }
        : { shades: relief }),
      farm: { type: "geojson", data: EMPTY },
      parcels: { type: "geojson", data: EMPTY, promoteId: "id" },
      around: { type: "geojson", data: EMPTY },
      ...OutlineEditor.sources,
    },
    layers: [
      {
        id: "ground",
        type: "background",
        paint: { "background-color": esriKey ? GROUND : "#4d6b45" },
      },
      esriKey
        ? {
            id: "imagery",
            type: "raster",
            source: "imagery",
            paint: { "raster-fade-duration": 250 },
          }
        : {
            id: "shades",
            type: "hillshade",
            source: "shades",
            paint: {
              "hillshade-exaggeration": 0.6,
              "hillshade-shadow-color": "#1c2c1d",
              "hillshade-highlight-color": "#a8bd84",
              "hillshade-accent-color": "#35502f",
            },
          },
      {
        id: "around",
        type: "fill",
        source: "around",
        paint: {
          "fill-color": GROUND,
          "fill-opacity": 0,
          "fill-opacity-transition": { duration: 900, delay: 0 },
          "fill-antialias": false,
        },
      },
      {
        id: "farm-line",
        type: "line",
        source: "farm",
        layout: { "line-join": "round" },
        paint: {
          "line-color": LIME,
          "line-width": 2.5,
          "line-dasharray": [3, 2],
        },
      },
      {
        id: "parcels-fill",
        type: "fill",
        source: "parcels",
        paint: {
          "fill-color": FILL_COLOR,
          "fill-opacity": FILL_OPACITY,
        },
      },
      {
        id: "parcels-line",
        type: "line",
        source: "parcels",
        layout: { "line-join": "round" },
        paint: {
          "line-color": [
            "case",
            ["any", isState("selected"), isState("pointed")],
            LIME,
            INK,
          ],
          "line-width": [
            "case",
            isState("selected"),
            4,
            isState("pointed"),
            3.5,
            2,
          ],
          "line-opacity": [
            "case",
            isState("redrawn"),
            0,
            isState("muted"),
            0.45,
            1,
          ],
        },
      },
      ...OutlineEditor.layers({ line: LIME, alert: ALERT }),
    ] as StyleSpecification["layers"],
  };
}

const EMPTY = { type: "FeatureCollection" as const, features: [] };
